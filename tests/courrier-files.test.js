import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { createNewCourrier } = await import(modulePath("src/services/courrier-files.js"));
const { extractFrontmatter, extractBody } = await import(modulePath("src/utils/frontmatter.js"));
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");

function baseInput(overrides = {}) {
  return {
    templateKey: "administratif",
    title: "",
    expediteur: "",
    destinataire: "",
    objet: "",
    date: "",
    ref: "",
    folderPath: "",
    templatePath: "",
    ...overrides,
  };
}

function createHost(chrono = {}) {
  return { settings: { chrono }, async saveSettings() {} };
}

// --- création dans le dossier choisi / dossier absent ---

test("createNewCourrier : crée le fichier dans le dossier choisi", async () => {
  const folder = new TFolder("Courrier", []);
  const { app } = createFakeVault([folder]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", folderPath: "Courrier" }));

  assert.equal(result.success, true);
  assert.equal(result.file.path, "Courrier/Demande.md");
});

test("createNewCourrier : crée le dossier de destination s'il est absent", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", folderPath: "Nouveau Dossier" }));

  assert.equal(result.success, true);
  assert.ok(app.vault.getAbstractFileByPath("Nouveau Dossier") instanceof TFolder);
  assert.equal(result.file.path, "Nouveau Dossier/Demande.md");
});

test("createNewCourrier : dossier vide crée le fichier à la racine du coffre", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande" }));

  assert.equal(result.file.path, "Demande.md");
});

// --- nom de fichier : dérivation, nettoyage, non vide ---

test("createNewCourrier : nom dérivé du titre en priorité", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();
  const result = await createNewCourrier(app, host, baseInput({ title: "Mon titre", objet: "Un objet", destinataire: "Quelqu'un" }));
  assert.equal(result.file.path, "Mon titre.md");
});

test("createNewCourrier : titre vide — nom dérivé de l'objet", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();
  const result = await createNewCourrier(app, host, baseInput({ objet: "Demande de subvention", destinataire: "Quelqu'un" }));
  assert.equal(result.file.path, "Demande de subvention.md");
});

test("createNewCourrier : titre et objet vides — nom dérivé du destinataire", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();
  const result = await createNewCourrier(app, host, baseInput({ destinataire: "Monsieur le Maire" }));
  assert.equal(result.file.path, "Monsieur le Maire.md");
});

test("createNewCourrier : validation d'un nom vide — titre/objet/destinataire tous vides produit quand même un fichier valide (jamais un nom vide)", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();
  const result = await createNewCourrier(app, host, baseInput());
  assert.equal(result.success, true);
  assert.match(result.file.path, /^Courrier-\d+\.md$/);
});

test("createNewCourrier : nettoyage du nom de fichier (caractères interdits remplacés, réutilise export-path du Lot 5)", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();
  const result = await createNewCourrier(app, host, baseInput({ title: 'Réf: "spéciale"?' }));
  assert.equal(result.file.path, 'Réf- -spéciale--.md');
});

// --- collision, jamais d'écrasement ---

test("createNewCourrier : collision de nom — suffixe -1, -2… jamais d'écrasement", async () => {
  const existing1 = new TFile("Demande.md", "contenu existant 1");
  const existing2 = new TFile("Demande-1.md", "contenu existant 2");
  const { app } = createFakeVault([existing1, existing2]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande" }));

  assert.equal(result.success, true);
  assert.equal(result.file.path, "Demande-2.md");
  assert.equal(existing1.content, "contenu existant 1", "le fichier existant n'est jamais touché");
  assert.equal(existing2.content, "contenu existant 2");
});

// --- pièces jointes copiées dans un sous-dossier propre à la soumission (Lot 14D) ---

test("createNewCourrier : pièces jointes copiées dans '<titre> - Pièces jointes', fm.pj référence les copies", async () => {
  const synopsis = new TFile("Roman1/Edition/Synopsis.md", "Résumé.");
  const { app } = createFakeVault([synopsis]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", pieceJointes: ["Roman1/Edition/Synopsis.md"] }));

  assert.equal(result.success, true);
  const fm = extractFrontmatter(result.file.content);
  assert.deepEqual(fm.pj, ["Demande - Pièces jointes/Synopsis.md"]);
  const copy = app.vault.getAbstractFileByPath("Demande - Pièces jointes/Synopsis.md");
  assert.ok(copy, "la copie doit exister");
  assert.equal(copy.content, "Résumé.");
  assert.ok(app.vault.getAbstractFileByPath("Roman1/Edition/Synopsis.md"), "l'original reste en place, jamais déplacé");
});

test("createNewCourrier : aucune pièce jointe sélectionnée — fm.pj absent, aucun sous-dossier créé", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande" }));

  const fm = extractFrontmatter(result.file.content);
  assert.equal(Object.hasOwn(fm, "pj"), false);
  assert.equal(app.vault.getAbstractFileByPath("Demande - Pièces jointes"), null);
});

test("createNewCourrier : pièce jointe source introuvable — ignorée silencieusement, la création réussit quand même", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", pieceJointes: ["Introuvable.md"] }));

  assert.equal(result.success, true);
  const fm = extractFrontmatter(result.file.content);
  assert.equal(Object.hasOwn(fm, "pj"), false);
});

test("createNewCourrier : deux pièces jointes sources de même nom — copiées sans écrasement (suffixe non destructeur)", async () => {
  const a = new TFile("Roman1/Note.md", "Version A.");
  const b = new TFile("Roman1/Archive/Note.md", "Version B.");
  const { app } = createFakeVault([a, b]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", pieceJointes: ["Roman1/Note.md", "Roman1/Archive/Note.md"] }));

  const fm = extractFrontmatter(result.file.content);
  assert.deepEqual(fm.pj, ["Demande - Pièces jointes/Note.md", "Demande - Pièces jointes/Note-1.md"]);
  assert.equal(app.vault.getAbstractFileByPath("Demande - Pièces jointes/Note.md").content, "Version A.");
  assert.equal(app.vault.getAbstractFileByPath("Demande - Pièces jointes/Note-1.md").content, "Version B.");
});

async function fakeDocx(app, destination, base) {
  const path = `${destination}/${base}.docx`;
  await app.vault.create(path, "DOCX");
  return path;
}

function submissionInput(pieceJointes, extra = {}) {
  return baseInput({
    templateKey: "commercial",
    title: "Soumission — Mon livre",
    destinataire: "Éditions Test",
    objet: "Soumission",
    folderPath: "Roman/Edition/Soumissions",
    submissionProjectName: "Mon livre",
    pieceJointes,
    ...extra,
  });
}

test("createNewCourrier : un Markdown de soumission est exporté en DOCX, sans copie Markdown", async () => {
  const synopsis = new TFile("Roman/Edition/Synopsis.md", "Résumé.");
  const { app } = createFakeVault([synopsis]);
  const calls = [];
  const copies = [];
  const originalCopy = app.vault.copy;
  app.vault.copy = async (file, path) => { copies.push([file.path, path]); return originalCopy(file, path); };
  const result = await createNewCourrier(app, createHost(), submissionInput([synopsis.path], {
    exportEditorialDocumentDocx: async (...args) => { calls.push(args); return fakeDocx(app, args[1], args[2]); },
  }));
  const packagePath = "Roman/Edition/Soumissions/Mon livre - Éditions Test/Dossier à envoyer";
  assert.deepEqual(calls, [[synopsis.path, packagePath, "Synopsis"]]);
  assert.deepEqual(copies, []);
  assert.deepEqual(extractFrontmatter(result.file.content).pj, [`${packagePath}/Synopsis.docx`]);
});

test("createNewCourrier : plusieurs Markdown de soumission sont tous délégués à Feuillets", async () => {
  const files = ["Synopsis.md", "Biographie.md", "Note d'intention.md"].map((name) => new TFile(`Roman/Edition/${name}`, "Texte."));
  const { app } = createFakeVault(files);
  const calls = [];
  const result = await createNewCourrier(app, createHost(), submissionInput(files.map((file) => file.path), {
    exportEditorialDocumentDocx: async (source, destination, base) => { calls.push([source, destination, base]); return fakeDocx(app, destination, base); },
  }));
  const fm = extractFrontmatter(result.file.content);
  assert.deepEqual(calls.map(([, , base]) => base), ["Synopsis", "Biographie", "Note d'intention"]);
  assert.deepEqual(fm.pj.map((path) => path.split("/").pop()), ["Synopsis.docx", "Biographie.docx", "Note d'intention.docx"]);
  assert.ok(fm.pj.every((path) => !path.endsWith(".md")));
});

test("createNewCourrier : PDF de soumission copié normalement, même avec l'export éditorial", async () => {
  const pdf = new TFile("Roman/Edition/Document.pdf", "PDF");
  const { app } = createFakeVault([pdf]);
  let editorialCalls = 0;
  const result = await createNewCourrier(app, createHost(), submissionInput([pdf.path], {
    exportEditorialDocumentDocx: async () => { editorialCalls += 1; return undefined; },
  }));
  const packagePath = "Roman/Edition/Soumissions/Mon livre - Éditions Test/Dossier à envoyer/Document.pdf";
  assert.equal(editorialCalls, 0);
  assert.deepEqual(extractFrontmatter(result.file.content).pj, [packagePath]);
  assert.ok(app.vault.getAbstractFileByPath(packagePath));
});

test("createNewCourrier : Markdown et PDF de soumission produisent les deux chemins finaux", async () => {
  const synopsis = new TFile("Roman/Edition/Synopsis.md", "Résumé.");
  const pdf = new TFile("Roman/Edition/Document.pdf", "PDF");
  const { app } = createFakeVault([synopsis, pdf]);
  const result = await createNewCourrier(app, createHost(), submissionInput([synopsis.path, pdf.path], {
    exportEditorialDocumentDocx: async (_source, destination) => fakeDocx(app, destination, "Synopsis"),
  }));
  const packagePath = "Roman/Edition/Soumissions/Mon livre - Éditions Test/Dossier à envoyer";
  assert.deepEqual(extractFrontmatter(result.file.content).pj, [`${packagePath}/Synopsis.docx`, `${packagePath}/Document.pdf`]);
});

test("createNewCourrier : sans callback éditorial, le Markdown de soumission conserve la copie historique", async () => {
  const synopsis = new TFile("Roman/Edition/Synopsis.md", "Résumé.");
  const { app } = createFakeVault([synopsis]);
  const result = await createNewCourrier(app, createHost(), submissionInput([synopsis.path]));
  const path = "Roman/Edition/Soumissions/Mon livre - Éditions Test/Dossier à envoyer/Synopsis.md";
  assert.deepEqual(extractFrontmatter(result.file.content).pj, [path]);
  assert.ok(app.vault.getAbstractFileByPath(path));
});

test("createNewCourrier : export éditorial échoué bloque la création", async () => {
  const synopsis = new TFile("Roman/Edition/Synopsis.md", "Résumé.");
  const { app } = createFakeVault([synopsis]);
  const result = await createNewCourrier(app, createHost(), submissionInput([synopsis.path], { exportEditorialDocumentDocx: async () => undefined }));
  assert.equal(result.success, false);
  assert.match(result.message, /Conversion en DOCX impossible/);
  assert.equal(app.vault.getAbstractFileByPath("Roman/Edition/Soumissions/Mon livre - Éditions Test"), null);
});

test("createNewCourrier : manuscrit et document éditorial sont joints sans doublon", async () => {
  const synopsis = new TFile("Roman/Edition/Synopsis.md", "Résumé.");
  const { app } = createFakeVault([synopsis]);
  const calls = [];
  const result = await createNewCourrier(app, createHost(), submissionInput([synopsis.path], {
    exportManuscritDocx: async (destination, base) => { calls.push(["manuscrit", destination, base]); return fakeDocx(app, destination, base); },
    exportEditorialDocumentDocx: async (source, destination, base) => { calls.push(["editorial", source, destination, base]); return fakeDocx(app, destination, base); },
  }));
  const packagePath = "Roman/Edition/Soumissions/Mon livre - Éditions Test/Dossier à envoyer";
  assert.deepEqual(calls, [["editorial", synopsis.path, packagePath, "Synopsis"], ["manuscrit", packagePath, "Manuscrit - Mon livre"]]);
  assert.deepEqual(extractFrontmatter(result.file.content).pj, [`${packagePath}/Manuscrit - Mon livre.docx`, `${packagePath}/Synopsis.docx`]);
});

// --- frontmatter et corps ---

test("createNewCourrier : frontmatter valide, uniquement les champs du contrat existant", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({
    templateKey: "administratif",
    title: "Demande",
    objet: "Objet du courrier",
    destinataire: "Monsieur le Maire",
  }));

  const fm = extractFrontmatter(result.file.content);
  assert.equal(fm.modele, "administratif");
  assert.equal(fm.objet, "Objet du courrier");
  assert.equal(fm.destinataire, "Monsieur le Maire");
  assert.equal(fm.suivi.statut, "Brouillon");
  assert.ok(fm.id.startsWith("crr-"));
  assert.ok(fm.created);
  assert.ok(fm.updated);
  assert.ok(fm.ref, "référence auto-générée pour un gabarit qui en a besoin");

  const knownKeys = ["modele", "locale", "objet", "destinataire", "suivi", "id", "created", "updated", "ref", "date"];
  for (const key of Object.keys(fm)) {
    assert.ok(knownKeys.includes(key), `clé YAML inattendue, hors contrat existant : ${key}`);
  }
});

test("createNewCourrier : sans locale, la frontmatter explicite fr-FR sans changer le TemplateKey", async () => {
  const { app } = createFakeVault([]);
  const result = await createNewCourrier(app, createHost(), baseInput({ templateKey: "commercial", title: "Demande" }));
  const fm = extractFrontmatter(result.file.content);
  assert.equal(fm.modele, "commercial");
  assert.equal(fm.locale, "fr-FR");
  assert.notEqual(fm.modele, "commercial-us");
});

test("createNewCourrier : locale en-US indépendante du type de courrier", async () => {
  const { app } = createFakeVault([]);
  const result = await createNewCourrier(app, createHost(), baseInput({ templateKey: "commercial", locale: "en-US", title: "Demande" }));
  const fm = extractFrontmatter(result.file.content);
  assert.equal(fm.modele, "commercial");
  assert.equal(fm.locale, "en-US");
  assert.notEqual(fm.modele, "en-US-commercial");
});

test("createNewCourrier : référence manuelle respectée si fournie (pas de génération automatique)", async () => {
  const { app } = createFakeVault([]);
  const host = createHost({ 2026: 5 });

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", ref: "REF-MANUELLE" }));

  const fm = extractFrontmatter(result.file.content);
  assert.equal(fm.ref, "REF-MANUELLE");
  assert.equal(host.settings.chrono[2026], 5, "le compteur chrono n'est pas incrémenté quand une référence manuelle est fournie");
});

test("createNewCourrier : gabarit note — pas de référence générée (le champ 'ref' n'existe pas pour ce gabarit)", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ templateKey: "note", title: "Note" }));

  const fm = extractFrontmatter(result.file.content);
  assert.equal(Object.hasOwn(fm, "ref"), false);
});

test("createNewCourrier : date préremplie si laissée vide, respectée si fournie", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();

  const withDate = await createNewCourrier(app, host, baseInput({ title: "A", date: "1 janvier 2030" }));
  assert.equal(extractFrontmatter(withDate.file.content).date, "1 janvier 2030");

  const withoutDate = await createNewCourrier(app, host, baseInput({ title: "B" }));
  assert.match(extractFrontmatter(withoutDate.file.content).date, /\d{4}/, "une date par défaut est bien présente");
});

test("createNewCourrier : corps minimal présent quand aucun modèle n'est choisi", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();
  const result = await createNewCourrier(app, host, baseInput({ title: "Demande" }));
  assert.equal(extractBody(result.file.content), "");
});

// --- modèle de texte facultatif ---

test("createNewCourrier : modèle appliqué comme corps initial quand sélectionné", async () => {
  const template = new TFile("Ressources/Modeles/Relance.md", "---\ntitre: Relance\n---\n\nCorps du modèle de relance.");
  const { app } = createFakeVault([template]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", templatePath: "Ressources/Modeles/Relance.md" }));

  assert.ok(extractBody(result.file.content).includes("Corps du modèle de relance."));
});

test("createNewCourrier : modèle absent — corps minimal, aucune erreur", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", templatePath: "Ressources/Modeles/Inexistant.md" }));

  assert.equal(result.success, true);
  assert.equal(extractBody(result.file.content), "");
});

test("createNewCourrier : destination dangereuse rejetée avant chrono et mutation", async () => {
  const { app } = createFakeVault([]);
  const host = createHost({ 2026: 7 });
  let saves = 0;
  host.saveSettings = async () => { saves++; };
  const before = { ...host.settings.chrono };

  const result = await createNewCourrier(app, host, baseInput({ folderPath: "../Escape" }));

  assert.equal(result.success, false);
  assert.deepEqual(host.settings.chrono, before);
  assert.equal(saves, 0);
  assert.equal(app.vault.getMarkdownFiles().length, 0);
  assert.equal(app.vault.getAbstractFileByPath("../Escape"), null);
});

test("createNewCourrier : modèle dangereux ignoré comme un modèle absent", async () => {
  const { app } = createFakeVault([]);
  const result = await createNewCourrier(app, createHost(), baseInput({ title: "Demande", templatePath: "../Template.md" }));
  assert.equal(result.success, true);
  assert.equal(extractBody(result.file.content), "");
});

test("createNewCourrier : destination normalisable stockée sous sa forme normalisée", async () => {
  const { app } = createFakeVault([]);
  const result = await createNewCourrier(app, createHost(), baseInput({ title: "Demande", folderPath: "Courriers//2026" }));
  assert.equal(result.file.path, "Courriers/2026/Demande.md");
});

test("createNewCourrier : pièce jointe dangereuse ignorée, pièce valide conservée", async () => {
  const source = new TFile("Documents/A.pdf", "PDF");
  const { app } = createFakeVault([source]);
  const result = await createNewCourrier(app, createHost(), baseInput({ title: "Demande", pieceJointes: [source.path, "../Escape.pdf"] }));
  assert.equal(result.success, true);
  assert.deepEqual(extractFrontmatter(result.file.content).pj, ["Demande - Pièces jointes/A.pdf"]);
});

test("createNewCourrier : retour éditorial dangereux non persisté", async () => {
  const source = new TFile("Documents/Synopsis.md", "Résumé");
  const { app } = createFakeVault([source]);
  const result = await createNewCourrier(app, createHost(), submissionInput([source.path], {
    exportEditorialDocumentDocx: async () => "../Escape.docx",
  }));
  assert.equal(result.success, false);
  assert.equal(app.vault.getAbstractFileByPath("Roman/Edition/Soumissions/Mon livre - Éditions Test"), null);
});

test("createNewCourrier : retour éditorial normalisable persisté normalisé", async () => {
  const source = new TFile("Documents/Synopsis.md", "Résumé");
  const { app } = createFakeVault([source]);
  const result = await createNewCourrier(app, createHost(), submissionInput([source.path], {
    exportEditorialDocumentDocx: async (_source, destination) => {
      await fakeDocx(app, destination, "Synopsis");
      return `${destination}//Synopsis.docx`;
    },
  }));
  assert.equal(result.success, true);
  assert.deepEqual(extractFrontmatter(result.file.content).pj, ["Roman/Edition/Soumissions/Mon livre - Éditions Test/Dossier à envoyer/Synopsis.docx"]);
});

test("createNewCourrier : retour manuscrit dangereux non persisté", async () => {
  const { app } = createFakeVault([]);
  const result = await createNewCourrier(app, createHost(), submissionInput([], {
    exportManuscritDocx: async () => "../Escape.docx",
  }));
  assert.equal(result.success, false);
  assert.equal(app.vault.getAbstractFileByPath("Roman/Edition/Soumissions/Mon livre - Éditions Test"), null);
});

test("createNewCourrier : modèle illisible — corps minimal, aucune erreur (échec de lecture capturé)", async () => {
  const template = new TFile("Ressources/Modeles/Illisible.md", "");
  const { app } = createFakeVault([template]);
  // Force une lecture en échec pour simuler un modèle illisible.
  app.vault.read = async () => { throw new Error("Lecture impossible"); };
  const host = createHost();

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande", templatePath: "Ressources/Modeles/Illisible.md" }));

  assert.equal(result.success, true, "un modèle illisible ne doit jamais empêcher la création");
  assert.equal(extractBody(result.file.content), "");
});

// --- erreur d'écriture ---

test("createNewCourrier : erreur d'écriture — résultat d'échec propre, sans lever", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();
  app.vault.create = async () => {
    throw new Error("Disque plein (simulation)");
  };

  const result = await createNewCourrier(app, host, baseInput({ title: "Demande" }));

  assert.equal(result.success, false);
  assert.match(result.message, /Disque plein/);
});

// --- absence d'API Electron/Node/privées ---

test("courrier-files.ts / new-courrier-modal.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const files = [
    [isCompiledTest ? "../../src/services" : "../src/services", "courrier-files.ts"],
    [isCompiledTest ? "../../src/modals" : "../src/modals", "new-courrier-modal.ts"],
  ];
  for (const [base, name] of files) {
    const source = await readFile(new URL(`${base}/${name}`, import.meta.url), "utf8");
    assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source), `${name} : aucun require('electron')`);
    assert.ok(!/\bBrowserWindow\b/.test(source), `${name} : aucune référence à BrowserWindow`);
    assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source), `${name} : aucun accès fs direct`);
    assert.ok(!/child_process/.test(source), `${name} : aucune référence à child_process`);
    assert.ok(!/vault\.adapter\.\w+\(/.test(source), `${name} : aucun appel direct à vault.adapter.*()`);
  }
});

test("un dossier de soumission déjà présent ne réserve aucune référence avant confirmation", async () => {
  const { app } = createFakeVault([]);
  const host = createHost();
  const data = submissionInput([], { templateKey: "commercial" });
  assert.equal((await createNewCourrier(app, host, data)).success, true);
  const chrono = { ...host.settings.chrono };
  const duplicate = await createNewCourrier(app, host, data);
  assert.equal(duplicate.success, false);
  assert.ok(duplicate.existingPath);
  assert.deepEqual(host.settings.chrono, chrono);
});
