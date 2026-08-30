import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { createSubmissionDraft, buildSubmissionBody, buildSubmissionSubject, resolveSubmissionFolderPath, exportSubmissionDocx, markApiSubmissionAsSent } = await import(modulePath("src/api.js"));
const { extractFrontmatter, extractBody } = await import(modulePath("src/utils/frontmatter.js"));
const { TEMPLATES } = await import(modulePath("src/constants.js"));
const { createFakeVault } = await import("./helpers/fake-vault.js");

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

test("buildSubmissionBody : synopsis, genre, nombre de mots et chemins apparaissent dans le corps préparé", () => {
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
  assert.match(body, /Mon Roman\/Manuscrit/);
  assert.match(body, /Manuscrit\.docx/);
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
    "fr-FR": ["Je vous soumets mon manuscrit", "Synopsis :", "Manuscrit :", "Document déjà exporté :", "Je reste à votre disposition"],
    "en-GB": ["I am submitting my manuscript", "Synopsis:", "Manuscript:", "Previously exported document:", "I would be pleased"],
    "en-US": ["I am submitting my manuscript", "Synopsis:", "Manuscript:", "Previously exported document:", "I would be happy"],
    "de-DE": ["Hiermit reiche ich mein Manuskript", "Wörtern", "Manuskript:", "Bereits exportiertes Dokument:", "Für Rückfragen"],
    "es-ES": ["Le presento mi manuscrito", "Sinopsis:", "Manuscrito:", "Documento exportado anteriormente:", "Quedo a su disposición"],
    "tr-TR": ["başlıklı manuskriptimi", "Özet:", "Manuskript:", "Daha önce dışa aktarılan belge:", "İhtiyaç duyabileceğiniz"],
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
