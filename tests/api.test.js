import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { createSubmissionDraft, buildSubmissionBody, buildSubmissionSubject, resolveSubmissionFolderPath, exportSubmissionDocx, markApiSubmissionAsSent } = await import(modulePath("src/api.js"));
const { extractFrontmatter, extractBody } = await import(modulePath("src/utils/frontmatter.js"));
const { TEMPLATES } = await import(modulePath("src/constants.js"));
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");

function createHost(activeFile = null) {
  const { app: vaultApp } = createFakeVault(activeFile ? [activeFile] : []);
  const app = { ...vaultApp, workspace: { getActiveFile: () => activeFile, getLeaf: () => ({ async openFile() {} }) } };
  const host = { app, settings: { chrono: {}, modelesFolder: "Ressources/Modeles" }, async saveSettings() {} };
  return host;
}

// --- API publique : createSubmissionDraft ---

test("createSubmissionDraft : données minimales — ouvre la modale préremplie, ne crée rien tout seul", () => {
  const host = createHost();

  const result = createSubmissionDraft(host, { titre: "La Traversée" });

  assert.equal(result.success, true);
  // Aucune écriture dans le coffre tant que l'utilisatrice n'a pas cliqué
  // "Créer" elle-même — la fonction n'a fait qu'ouvrir la modale.
  assert.equal(host.app.vault.getMarkdownFiles().length, 0);
});

test("createSubmissionDraft : titre manquant — échec propre avec message clair, aucune modale requise pour le constater", () => {
  const host = createHost();

  const result = createSubmissionDraft(host, { titre: "" });

  assert.equal(result.success, false);
  assert.match(result.message, /Titre/);
});

test("createSubmissionDraft : données absentes/undefined — échec propre, ne lève jamais", () => {
  const host = createHost();

  assert.doesNotThrow(() => createSubmissionDraft(host, undefined));
  const result = createSubmissionDraft(host, undefined);
  assert.equal(result.success, false);
});

test("createSubmissionDraft : transmet exportEditorialDocumentDocx au préremplissage de la modale", async () => {
  const { NewCourrierModal } = await import(modulePath("src/modals/new-courrier-modal.js"));
  const host = createHost();
  const exportEditorialDocumentDocx = async () => undefined;
  let received;
  const originalOpen = NewCourrierModal.prototype.open;
  NewCourrierModal.prototype.open = function () {
    received = this.exportEditorialDocumentDocx;
  };
  try {
    assert.equal(createSubmissionDraft(host, { titre: "La Traversée", exportEditorialDocumentDocx }).success, true);
    assert.equal(received, exportEditorialDocumentDocx);
  } finally {
    NewCourrierModal.prototype.open = originalOpen;
  }
});

test("createSubmissionDraft : soumission bout-en-bout — la modale préremplie crée un courrier commercial complet et autonome", async () => {
  const { NewCourrierModal } = await import(modulePath("src/modals/new-courrier-modal.js"));
  const { FakeElement } = await import("./helpers/fake-dom.js");
  const host = createHost();

  const modal = new NewCourrierModal(host.app, host, {
    templateKey: "commercial",
    title: "Soumission — La Traversée",
    objet: "Soumission éditoriale — La Traversée",
    initialBody: "Corps de soumission préparé.",
  });
  modal.contentEl = new FakeElement();
  modal.onOpen();
  await modal.submit();

  const created = host.app.vault.getAbstractFileByPath("Soumission — La Traversée.md");
  assert.ok(created, "le fichier doit être créé après soumission manuelle du formulaire");
  const fm = extractFrontmatter(created.content);
  assert.equal(fm.modele, "commercial");
  assert.equal(fm.objet, "Soumission éditoriale — La Traversée");
  assert.equal(extractBody(created.content), "Corps de soumission préparé.");
  assert.ok(TEMPLATES.commercial, "le gabarit commercial doit exister");
});

test("buildSubmissionBody : synopsis, genre, nombre de mots figurent dans le corps sans chemins du coffre", () => {
  const body = buildSubmissionBody({
    titre: "La Traversée",
    auteur: "J. Dupont",
    genre: "roman",
    nombreMots: 82000,
    synopsis: "Une traversée initiatique.",
    manuscritPath: "Mon Roman/Manuscrit",
    documentExportePath: "Mon Roman/Sortie/Manuscrit.docx",
  });

  assert.match(body, /La Traversée/);
  assert.match(body, /roman/);
  assert.match(body, /82000 mots/);
  assert.match(body, /Une traversée initiatique/);
  assert.doesNotMatch(body, /Mon Roman\/Manuscrit/);
  assert.doesNotMatch(body, /Manuscrit\.docx/);
});

test("buildSubmissionBody : champs facultatifs absents — jamais de ligne vide ni 'undefined' affiché", () => {
  const body = buildSubmissionBody({ titre: "Seul le titre" });

  assert.match(body, /Seul le titre/);
  assert.ok(!body.includes("undefined"));
  assert.ok(!/\n\n\n/.test(body), "pas de double ligne vide pour un champ absent");
});

test("buildSubmissionBody : les six locales utilisent leur texte éditorial", () => {
  const data = {
    titre: "Mon roman",
    genre: "roman",
    nombreMots: 42000,
    synopsis: "Une histoire.",
    manuscritPath: "Manuscrit.md",
    documentExportePath: "Roman.docx",
  };
  const expected = {
    "fr-FR": ["Je vous soumets mon manuscrit", "Synopsis :", "Je reste à votre disposition"],
    "en-GB": ["I am submitting my manuscript", "Synopsis:", "I would be pleased"],
    "en-US": ["I am submitting my manuscript", "Synopsis:", "I would be happy"],
    "de-DE": ["Hiermit reiche ich mein Manuskript", "Wörtern", "Für Rückfragen"],
    "es-ES": ["Le presento mi manuscrito", "Sinopsis:", "Quedo a su disposición"],
    "tr-TR": ["başlıklı manuskriptimi", "Özet:", "İhtiyaç duyabileceğiniz"],
  };

  for (const [locale, fragments] of Object.entries(expected)) {
    const body = buildSubmissionBody(data, locale);
    for (const fragment of fragments) assert.ok(body.includes(fragment), `${locale}: ${fragment}`);
    assert.ok(!body.includes("undefined"));
  }
  assert.equal(buildSubmissionBody(data), buildSubmissionBody(data, "fr-FR"));
});

test("buildSubmissionBody : omet les champs facultatifs sans lignes artificielles", () => {
  const body = buildSubmissionBody({ titre: "Titre" }, "en-US");
  assert.ok(!body.includes("undefined"));
  assert.ok(!body.includes("Manuscript:"));
  assert.ok(!body.includes("\n\n\n"));
});

test("buildSubmissionSubject : localise le sujet avec repli français", () => {
  const data = { titre: "Mon roman" };
  assert.equal(buildSubmissionSubject(data), "Soumission éditoriale — Mon roman");
  assert.equal(buildSubmissionSubject(data, "en-GB"), "Manuscript submission — Mon roman");
  assert.equal(buildSubmissionSubject(data, "en-US"), "Manuscript submission — Mon roman");
  assert.equal(buildSubmissionSubject(data, "de-DE"), "Manuskripteinreichung — Mon roman");
  assert.equal(buildSubmissionSubject(data, "es-ES"), "Envío de manuscrito — Mon roman");
  assert.equal(buildSubmissionSubject(data, "tr-TR"), "Manuskript gönderimi — Mon roman");
});

// --- pièces jointes / dossier de destination (Lot 14C, corrigé au Lot 14D) ---

test("resolveSubmissionFolderPath : dérive <editionFolderPath>/Soumissions du chemin RÉEL transmis par Feuillets", () => {
  // Le nom exact reçu est réutilisé tel quel, avec ou sans accent — jamais
  // reconstruit par Courrier (voir AUDIT-FIDELITE.md, correctif Lot 14D :
  // Courrier calculait auparavant son propre "Édition" accentué, différent
  // du vrai dossier "Edition" du projet).
  assert.equal(resolveSubmissionFolderPath("Roman1/Edition"), "Roman1/Edition/Soumissions");
  assert.equal(resolveSubmissionFolderPath("Roman1/Édition"), "Roman1/Édition/Soumissions");
});

test("resolveSubmissionFolderPath : chemin Édition absent — chaîne vide, jamais une erreur", () => {
  assert.equal(resolveSubmissionFolderPath(undefined), "");
});

test("resolveSubmissionFolderPath : rejette traversée, absolu POSIX et chemin Windows", () => {
  assert.throws(() => resolveSubmissionFolderPath("../Projet"));
  assert.throws(() => resolveSubmissionFolderPath("/tmp/Projet"));
  assert.throws(() => resolveSubmissionFolderPath("C:\\Projet"));
  assert.equal(resolveSubmissionFolderPath("Edition/Projet"), "Edition/Projet/Soumissions");
});

test("createSubmissionDraft : édition dangereuse échoue sans ouvrir la modale", async () => {
  const { NewCourrierModal } = await import(modulePath("src/modals/new-courrier-modal.js"));
  const host = createHost();
  const originalOpen = NewCourrierModal.prototype.open;
  let opened = false;
  NewCourrierModal.prototype.open = function () { opened = true; };
  try {
    const result = createSubmissionDraft(host, { titre: "Livre", editionFolderPath: "../Projet" });
    assert.equal(result.success, false);
    assert.equal(opened, false);
  } finally {
    NewCourrierModal.prototype.open = originalOpen;
  }
});

test("API publique : chemins de lettre dangereux retournent introuvable", async () => {
  const host = createHost();
  const exported = await exportSubmissionDocx(host, "../Lettre.md");
  const sent = await markApiSubmissionAsSent(host, "/tmp/Lettre.md");
  assert.equal(exported.success, false);
  assert.match(exported.message, /introuvable/);
  assert.equal(sent.success, false);
  assert.match(sent.message, /introuvable/);
});

function submissionFixture({ name, letter, packagePath, packageFiles = [], frontmatter = "" }) {
  const submissionPath = `Roman1/Edition/Soumissions/${name}`;
  const entries = [
    new TFolder("Roman1", []),
    new TFolder("Roman1/Edition", []),
    new TFolder("Roman1/Edition/Soumissions", []),
    new TFolder(submissionPath, []),
  ];
  if (letter) entries.push(new TFile(`${submissionPath}/Lettre.md`, `---\nmodele: commercial\nprojet: Roman\n${frontmatter}---\n\nLettre.`));
  if (packagePath) entries.push(new TFolder(packagePath, []));
  for (const file of packageFiles) entries.push(new TFile(`${packagePath}/${file}`, ""));
  return entries;
}

test("listProjectSubmissions : dossier absent ou chemin dangereux renvoie une liste vide", async () => {
  const host = createHost();
  assert.deepEqual(await (await import(modulePath("src/api.js"))).listProjectSubmissions(host, "Roman1/Edition"), []);
  const { listProjectSubmissions } = await import(modulePath("src/api.js"));
  for (const path of ["../Projet", "/tmp/Projet", "C:\\Projet", ""]) {
    assert.deepEqual(await listProjectSubmissions(host, path), []);
  }
});

test("listProjectSubmissions : expose une soumission complète sans exposer sa structure interne", async () => {
  const packagePath = "Roman1/Edition/Soumissions/La Traversée - Éditions du Vent/Dossier à envoyer";
  const entries = submissionFixture({
    name: "La Traversée - Éditions du Vent",
    letter: true,
    packagePath,
    packageFiles: ["Manuscrit - La Traversée.docx", "Lettre - La Traversée - Éditions du Vent.docx", "Synopsis.docx"],
    frontmatter: "destinataire_nom: Éditions du Vent\nsuivi:\n  statut: Envoyé\n  date_envoi: 2026-08-30\n  date_relance: 2026-09-30\ndossier_a_envoyer: " + packagePath + "\n",
  });
  const { app } = createFakeVault(entries);
  const { listProjectSubmissions } = await import(modulePath("src/api.js"));

  assert.deepEqual(await listProjectSubmissions({ app }, "Roman1/Edition"), [{
    letterPath: "Roman1/Edition/Soumissions/La Traversée - Éditions du Vent/Lettre.md",
    folderPath: packagePath,
    recipient: "Éditions du Vent",
    status: "Envoyé",
    sentDate: "2026-08-30",
    reminderDate: "2026-09-30",
    manuscriptDocxReady: true,
    letterDocxReady: true,
  }]);
});

test("listProjectSubmissions : applique les fallbacks de destinataire, lettre et paquet", async () => {
  const custom = submissionFixture({
    name: "Sans métadonnées",
    letter: true,
    frontmatter: "destinataire: Maison Exemple\n",
  });
  const missingLetter = submissionFixture({
    name: "Livre sans lettre",
    letter: false,
    packagePath: "Roman1/Edition/Soumissions/Livre sans lettre/Dossier à envoyer",
    packageFiles: ["Manuscrit - Livre.docx"],
  });
  const { app } = createFakeVault([
    ...custom,
    ...missingLetter,
  ]);
  const { listProjectSubmissions } = await import(modulePath("src/api.js"));
  const result = await listProjectSubmissions({ app }, "Roman1/Edition");

  const withoutMetadata = result.find((item) => item.recipient === "Maison Exemple");
  const withoutLetter = result.find((item) => item.recipient === "Livre sans lettre");
  assert.equal(withoutMetadata.status, "Brouillon");
  assert.equal(withoutMetadata.manuscriptDocxReady, false);
  assert.equal(withoutLetter, undefined);
});

test("listProjectSubmissions : le contenu réel de la lettre prime sur un cache ancien et le résultat est trié", async () => {
  const names = ["Zulu Editions", "Alpha Editions", "Maison Beta"];
  const entries = names.flatMap((name) => submissionFixture({ name, letter: true, frontmatter: `suivi:\n  statut: Envoyé\n` }));
  const { app } = createFakeVault(entries);
  const letters = names.map((name) => app.vault.getAbstractFileByPath(`Roman1/Edition/Soumissions/${name}/Lettre.md`));
  app.metadataCache.getFileCache = () => ({ frontmatter: { suivi: { statut: "Brouillon" } } });
  const originalRead = app.vault.read;
  app.vault.read = async (file) => originalRead(file);
  const { listProjectSubmissions } = await import(modulePath("src/api.js"));
  const result = await listProjectSubmissions({ app }, "Roman1/Edition");
  assert.deepEqual(result.map((item) => item.recipient), names.sort((a, b) => a.localeCompare(b, "fr")));
  assert.ok(result.every((item) => item.status === "Envoyé"));
  assert.ok(letters.every((letter) => app.vault.getAbstractFileByPath(letter.path) === letter));
});

test("createSubmissionDraft : pièces jointes copiées dans un sous-dossier propre à la soumission, dossier Soumissions correct", async () => {
  const { NewCourrierModal } = await import(modulePath("src/modals/new-courrier-modal.js"));
  const { FakeElement } = await import("./helpers/fake-dom.js");
  const host = createHost();
  await host.app.vault.create("Roman1/Edition/Synopsis.md", "Résumé du roman.");
  await host.app.vault.createBinary("Roman1/Sortie/Manuscrit.docx", new Uint8Array([1, 2, 3]));

  const modal = new NewCourrierModal(host.app, host, {
    templateKey: "commercial",
    title: "Soumission — La Traversée",
    objet: "Soumission éditoriale — La Traversée",
    initialBody: "Corps.",
    folderPath: resolveSubmissionFolderPath("Roman1/Edition"),
    pieceJointes: ["Roman1/Edition/Synopsis.md", "Roman1/Sortie/Manuscrit.docx"],
    submissionProjectName: "La Traversée",
    modelOrigin: "Modèle intégré par défaut",
  });
  modal.contentEl = new FakeElement();
  modal.onOpen();
  modal.destinataire = "Éditions du Vent\nParis";
  await modal.submit();

  const submissionFolder = "Roman1/Edition/Soumissions/La Traversée - Éditions du Vent";
  const created = host.app.vault.getAbstractFileByPath(`${submissionFolder}/Lettre.md`);
  assert.ok(created, "le courrier doit être créé dans Edition/Soumissions");

  const fm = extractFrontmatter(created.content);
  const expectedFolder = `${submissionFolder}/Dossier à envoyer`;
  assert.deepEqual(fm.pj, [`${expectedFolder}/Synopsis.md`, `${expectedFolder}/Manuscrit.docx`]);
  assert.equal(fm.dossier_a_envoyer, expectedFolder);
  assert.equal(fm.destinataire_nom, "Éditions du Vent");
  assert.equal(fm.modele_origine, "Modèle intégré par défaut");

  // Les copies existent réellement, distinctes des originaux (toujours en
  // place, jamais déplacés) — sources, copies et le courrier lui-même
  // restent bien séparés.
  assert.ok(host.app.vault.getAbstractFileByPath(`${expectedFolder}/Synopsis.md`));
  assert.equal(host.app.vault.getAbstractFileByPath(`${submissionFolder}/Pièces jointes - Synopsis.md`), null);
  assert.ok(host.app.vault.getAbstractFileByPath("Roman1/Edition/Synopsis.md"), "l'original doit rester en place");
});

test("createSubmissionDraft : même projet et destinataire — ouvre l'existante au lieu de créer automatiquement -1", async () => {
  const { createNewCourrier } = await import(modulePath("src/services/courrier-files.js"));
  const host = createHost();
  const input = {
    templateKey: "commercial",
    title: "Soumission — La Traversée",
    expediteur: "Autrice",
    destinataire: "Éditions du Vent",
    objet: "Soumission",
    date: "1 août 2026",
    ref: "",
    folderPath: "Roman1/Edition/Soumissions",
    templatePath: "",
    submissionProjectName: "La Traversée",
  };

  const first = await createNewCourrier(host.app, host, input);
  const second = await createNewCourrier(host.app, host, input);

  assert.equal(first.success, true);
  assert.equal(second.success, false);
  assert.equal(second.existingPath, "Roman1/Edition/Soumissions/La Traversée - Éditions du Vent/Lettre.md");
  assert.equal(host.app.vault.getAbstractFileByPath("Roman1/Edition/Soumissions/La Traversée - Éditions du Vent-1"), null);
});

test("api.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src" : "../src";
  const source = await readFile(new URL(`${base}/api.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
});

test("trois soumissions réutilisent la même lettre source avec une identité indépendante", async () => {
  const { prepareSubmissionFromLetter, duplicateSubmission, listProjectSubmissions } = await import(modulePath("src/api.js"));
  const { getPacketLetter } = await import(modulePath("src/services/editorial-packet.js"));
  const { NewCourrierModal } = await import(modulePath("src/modals/new-courrier-modal.js"));
  const { extractRawBody } = await import(modulePath("src/utils/frontmatter.js"));
  const edition = "Roman/Edition";
  const source = edition + "/Aux éditeurs.md";
  const oldRef = `${new Date().getFullYear()}-001`;
  const rawBody = "\n\n  _Madame_, voici mon texte.  \n\n";
  const contents = [
    "---", "modele: particulier", "locale: en-GB", "id: crr-verification", `ref: ${oldRef}`,
    "destinataire: Éditions des Pins", "expediteur: Louise du Lac", "signature: Camille",
    "signature_image: Ressources/Paraphe.png", "mentions: Confidentiel", "suivi:", "  statut: Envoyé",
    "  date_relance: 2099-06-05", "  date_envoi: 2026-03-05", "  mode_envoi: LRAR",
    "statut: Envoyé", "date_envoi: 2026-04-05", "date_relance: 2099-09-10",
    "dossier_archive: Roman/Edition/Versions envoyées/Ancien", "pieces_jointes: ancien.pdf",
    "pj:", "  - Edition/Exports/ancien.pdf", "---",
  ].join("\n") + rawBody;
  const file = new TFile(source, contents);
  const { app } = createFakeVault([new TFolder("Roman"), new TFolder(edition), new TFolder(edition + "/Soumissions"), file]);
  app.workspace = { getActiveFile: () => file, getLeaf: () => ({ async openFile() {} }) };
  const host = { app, settings: { chrono: {} }, async saveSettings() {} };
  const paths = [];
  const data = {
    filePath: source, editionFolderPath: edition, titre: "Roman",
    editorialSubmission: {
      plan: { name: "Envoi", projectRoot: "Roman/Manuscrit", sources: [], format: "composite", manuscript: "none" },
      expected: ["Dossier.pdf"],
    },
    onCreated: path => paths.push(path),
  };

  let opened;
  const originalOpen = NewCourrierModal.prototype.open;
  NewCourrierModal.prototype.open = function () { opened = this; };
  try {
    assert.deepEqual(await prepareSubmissionFromLetter(host, data), { success: true });
    assert.deepEqual(await listProjectSubmissions(host, edition), []);
    assert.equal(opened.destinataire, "Éditions des Pins");
    for (const recipient of ["Éditions des Pins", "Éditions des Roches", "Éditions des Rives"]) {
      assert.deepEqual(await prepareSubmissionFromLetter(host, data), { success: true });
      assert.equal(opened.destinataire, "Éditions des Pins");
      if (recipient !== opened.destinataire) {
        opened.destinataire = recipient;
        opened.submissionRecipientName = "";
      }
      await opened.submit();
    }
    assert.equal(app.vault.getAbstractFileByPath(source), file);
    assert.equal(file.content, contents);
    const summaries = await listProjectSubmissions(host, edition);
    assert.equal(summaries.length, 3);
    assert.deepEqual(new Set(paths), new Set(summaries.map(summary => summary.letterPath)));
    const ids = new Set([extractFrontmatter(contents).id]);
    const refs = new Set([oldRef]);
    for (const summary of summaries) {
      const copy = app.vault.getAbstractFileByPath(summary.letterPath);
      const fm = extractFrontmatter(copy.content);
      assert.equal(extractRawBody(copy.content), rawBody);
      assert.equal(fm.destinataire, summary.recipient);
      assert.equal(fm.signature, "Camille");
      assert.equal(fm.signature_image, "Ressources/Paraphe.png");
      assert.equal(fm.expediteur, "Louise du Lac");
      assert.equal(fm.modele, "particulier");
      assert.equal(fm.locale, "en-GB");
      assert.equal(fm.mode_envoi, "LRAR");
      assert.deepEqual(fm.suivi, { statut: "Brouillon" });
      for (const key of ["pj", "pieces_jointes", "statut", "date_envoi", "date_relance", "dossier_archive"]) {
        assert.equal(fm[key], undefined, key);
      }
      assert.deepEqual(app.vault.getAbstractFileByPath(summary.folderPath).children, []);
      assert.ok(getPacketLetter(app, {}, copy.path).tracked);
      ids.add(fm.id);
      refs.add(fm.ref);
    }
    assert.equal(ids.size, 4);
    assert.equal(refs.size, 4);

    opened = undefined;
    assert.deepEqual(await prepareSubmissionFromLetter(host, { ...data, filePath: paths[0] }), { success: true, path: paths[0] });
    assert.equal(opened, undefined);
    assert.equal((await listProjectSubmissions(host, edition)).length, 3);

    assert.deepEqual(await duplicateSubmission(host, paths[0]), { success: true });
    assert.equal(opened.destinataire, "");
    opened.destinataire = "Éditions des Dunes";
    await opened.submit();
    const duplicate = (await listProjectSubmissions(host, edition)).find(summary => summary.recipient === "Éditions des Dunes");
    assert.ok(duplicate?.letterPath);
    const duplicatedFile = app.vault.getAbstractFileByPath(duplicate.letterPath);
    assert.equal(extractRawBody(duplicatedFile.content), rawBody);
    assert.equal(extractFrontmatter(duplicatedFile.content).signature, "Camille");
    assert.deepEqual(extractFrontmatter(duplicatedFile.content).suivi, { statut: "Brouillon" });
    assert.equal(file.content, contents);
  } finally {
    NewCourrierModal.prototype.open = originalOpen;
  }
});

test("une soumission documentaire garde son suivi sans produire de lettre", async () => {
  const { listProjectSubmissions } = await import(modulePath("src/api.js"));
  const { editorialSubmission, getPacketLetter } = await import(modulePath("src/services/editorial-packet.js"));
  const { createNewCourrier } = await import(modulePath("src/services/courrier-files.js"));
  const edition = "Roman/Edition";
  const { app } = createFakeVault([new TFolder("Roman"), new TFolder(edition), new TFolder(edition + "/Soumissions")]);
  const result = await createNewCourrier(app, {}, {
    templateKey: "commercial", title: "Roman", objet: "Soumission", date: "", ref: "", templatePath: "",
    expediteur: "", destinataire: "Portail du livre", folderPath: edition + "/Soumissions", submissionProjectName: "Roman",
    editorialSubmission: {
      plan: { name: "Dossier", projectRoot: "Roman/Manuscrit", sources: ["Roman/Edition/Pitch.md"], format: "composite", manuscript: "none" },
      expected: ["Dossier.pdf"], withoutLetter: true,
    },
  });
  assert.equal(result.success, true);
  const record = result.file;
  const [summary] = await listProjectSubmissions({ app }, edition);
  assert.equal(summary.recordPath, record.path);
  assert.equal(record.name, "Soumission.md");
  assert.equal(summary.letterPath, undefined);
  assert.equal(summary.recipient, "Portail du livre");
  assert.equal(extractBody(record.content), "");
  assert.equal(editorialSubmission(extractFrontmatter(record.content)).withoutLetter, true);
  assert.equal(getPacketLetter(app, {}, record.path), undefined);
});

test("le suivi ignore les notes ordinaires et lit l’ancien YAML de la véritable fiche renommée", async () => {
  const { listProjectSubmissions } = await import(modulePath("src/api.js"));
  const { suiviDate, updateField } = await import(modulePath("src/utils/frontmatter.js"));
  const path = "Roman1/Edition/Soumissions/Maison";
  const note = new TFile(path + "/Lettre.md", "---\nmodele: commercial\nobjet: Courrier sans soumission\n---\n");
  const record = new TFile(path + "/Dépôt du roman.md", "---\nmodele: commercial\nprojet: Roman\n"
    + "destinataire_nom: Ancienne maison\ndestinataire: Ancienne maison\nstatut: envoye\ndate_envoi: 2026-08-30\n"
    + "date_relance: 2026-09-30T00:00:00Z\n---\n");
  const ignored = submissionFixture({ name: "Notes", letter: false });
  ignored.push(new TFile("Roman1/Edition/Soumissions/Notes/Soumission.md", "# Notes"));
  const { app } = createFakeVault([...ignored, new TFolder(path), note, record]);
  await updateField(app, record, "destinataire", "Nouvelle maison\nParis");
  const [summary, other] = await listProjectSubmissions({ app }, "Roman1/Edition");
  assert.equal(other, undefined);
  assert.equal(summary.letterPath, record.path);
  assert.equal(summary.recipient, "Nouvelle maison");
  assert.equal(summary.status, "Envoyé");
  assert.equal(summary.sentDate, "2026-08-30");
  assert.equal(summary.reminderDate, "2026-09-30");
  assert.equal(suiviDate(new Date("2026-10-11T00:00:00Z")), "2026-10-11");
});
