import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const {
  getPieceJointes,
  addPieceJointe,
  removePieceJointe,
  resolveVersionsEnvoyeesFolder,
  markSubmissionAsSent,
} = await import(modulePath("src/services/courrier-submission.js"));
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");

function letterFile(path, yaml, body = "Corps.") {
  return new TFile(path, `---\n${yaml}---\n\n${body}`);
}

function withNotices(fn) {
  const notices = [];
  const previous = Notice.onCreate;
  Notice.onCreate = (m) => notices.push(m);
  return Promise.resolve(fn(notices)).finally(() => {
    Notice.onCreate = previous;
  });
}

// --- getPieceJointes : lecture liste / chaîne unique / absente ---

test("getPieceJointes : liste déjà présente renvoyée telle quelle", () => {
  const fm = { pj: ["A.docx", "B.md"] };
  assert.deepEqual(getPieceJointes(fm), ["A.docx", "B.md"]);
});

test("getPieceJointes : ancienne valeur en chaîne unique lue comme liste à un élément", () => {
  const fm = { pj: "Ressources/doc.pdf" };
  assert.deepEqual(getPieceJointes(fm), ["Ressources/doc.pdf"]);
});

test("getPieceJointes : absente — liste vide, sans lever", () => {
  assert.deepEqual(getPieceJointes({}), []);
});

test("getPieceJointes : filtre les chemins dangereux", () => {
  assert.deepEqual(getPieceJointes({ pj: ["Documents/A.pdf", "../Escape.pdf", "/tmp/x.pdf"] }), ["Documents/A.pdf"]);
});

// --- addPieceJointe / removePieceJointe ---

test("addPieceJointe : ajoute un chemin, jamais de doublon", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - A.docx\n");
  const { app } = createFakeVault([file]);

  await addPieceJointe(app, file, "B.md");
  await addPieceJointe(app, file, "A.docx");

  const cache = app.metadataCache.getFileCache(file);
  assert.deepEqual(cache.frontmatter.pj, ["A.docx", "B.md"]);
});

test("addPieceJointe : chemin vide ignoré", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n");
  const { app } = createFakeVault([file]);
  const before = file.content;

  await addPieceJointe(app, file, "   ");

  assert.equal(file.content, before);
});

test("addPieceJointe : chemin dangereux ignoré", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n");
  const { app } = createFakeVault([file]);
  await addPieceJointe(app, file, "../Escape.pdf");
  assert.equal(Object.hasOwn(app.metadataCache.getFileCache(file)?.frontmatter ?? {}, "pj"), false);
});

test("addPieceJointe : chemin normalisable stocké normalisé", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n");
  const { app } = createFakeVault([file]);
  await addPieceJointe(app, file, "Documents//A.pdf");
  assert.deepEqual(app.metadataCache.getFileCache(file).frontmatter.pj, ["Documents/A.pdf"]);
});

test("removePieceJointe : retire un chemin, supprime la clé si la liste devient vide", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - A.docx\n");
  const { app } = createFakeVault([file]);

  await removePieceJointe(app, file, "A.docx");

  const cache = app.metadataCache.getFileCache(file);
  assert.equal(Object.hasOwn(cache.frontmatter, "pj"), false);
});

test("removePieceJointe : ne retire que le chemin demandé, garde le reste", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - A.docx\n  - B.md\n");
  const { app } = createFakeVault([file]);

  await removePieceJointe(app, file, "A.docx");

  const cache = app.metadataCache.getFileCache(file);
  assert.deepEqual(cache.frontmatter.pj, ["B.md"]);
});

test("removePieceJointe : cible normalisable retire la valeur normalisée", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - Documents/A.pdf\n");
  const { app } = createFakeVault([file]);
  await removePieceJointe(app, file, "Documents//A.pdf");
  assert.equal(Object.hasOwn(app.metadataCache.getFileCache(file)?.frontmatter ?? {}, "pj"), false);
});

// --- resolveVersionsEnvoyeesFolder ---

test("resolveVersionsEnvoyeesFolder : voisin de Soumissions si le courrier y vit", () => {
  assert.equal(
    resolveVersionsEnvoyeesFolder("Roman1/Édition/Soumissions/Lettre.md"),
    "Roman1/Édition/Versions envoyées"
  );
});

test("resolveVersionsEnvoyeesFolder : Soumissions à la racine du coffre", () => {
  assert.equal(resolveVersionsEnvoyeesFolder("Soumissions/Lettre.md"), "Versions envoyées");
});

test("resolveVersionsEnvoyeesFolder : courrier ailleurs — sous-dossier local, sans planter", () => {
  assert.equal(resolveVersionsEnvoyeesFolder("Autre dossier/Lettre.md"), "Autre dossier/Versions envoyées");
});

test("resolveVersionsEnvoyeesFolder : courrier à la racine du coffre", () => {
  assert.equal(resolveVersionsEnvoyeesFolder("Lettre.md"), "Versions envoyées");
});

// --- markSubmissionAsSent ---

test("markSubmissionAsSent : copie le courrier et ses pièces jointes dans un sous-dossier propre à l'envoi, statut passe à Envoyé", async () => {
  const pjFile = new TFile("Roman1/Édition/Soumissions/Synopsis.md", "Résumé.");
  const file = letterFile("Roman1/Édition/Soumissions/Lettre.md", "modele: commercial\nobjet: Soumission\npj:\n  - Roman1/Édition/Soumissions/Synopsis.md\n");
  const { app } = createFakeVault([pjFile, file]);

  const result = await withNotices(() => markSubmissionAsSent(app, file, { pj: ["Roman1/Édition/Soumissions/Synopsis.md"] }));

  assert.equal(result.success, true);
  assert.equal(result.folder, "Roman1/Édition/Versions envoyées/Lettre");
  assert.ok(app.vault.getAbstractFileByPath("Roman1/Édition/Versions envoyées/Lettre/Lettre.md"), "la lettre doit être copiée dans son propre sous-dossier");
  assert.ok(
    app.vault.getAbstractFileByPath("Roman1/Édition/Versions envoyées/Lettre/Pièces jointes/Synopsis.md"),
    "la pièce jointe doit être copiée dans un sous-dossier 'Pièces jointes' séparé de la lettre"
  );
  // Le brouillon original reste en place (copie, jamais un déplacement).
  assert.ok(app.vault.getAbstractFileByPath("Roman1/Édition/Soumissions/Lettre.md"));
  assert.ok(app.vault.getAbstractFileByPath("Roman1/Édition/Soumissions/Synopsis.md"), "la source de la pièce jointe reste aussi en place");

  const cache = app.metadataCache.getFileCache(file);
  assert.equal(cache.frontmatter.suivi.statut, "Envoyé");
});

test("markSubmissionAsSent : ne remplace jamais un envoi déjà présent — sous-dossier suffixé, jamais d'écrasement", async () => {
  const file = letterFile("Roman1/Édition/Soumissions/Lettre.md", "modele: commercial\nobjet: Soumission\n");
  const existingFolder = new TFolder("Roman1/Édition/Versions envoyées/Lettre", []);
  const existingLetter = new TFile("Roman1/Édition/Versions envoyées/Lettre/Lettre.md", "Version déjà envoyée précédemment.");
  const { app } = createFakeVault([file, existingFolder, existingLetter]);

  await withNotices(() => markSubmissionAsSent(app, file, {}));

  assert.equal(existingLetter.content, "Version déjà envoyée précédemment.", "l'envoi existant ne doit jamais être écrasé");
  assert.ok(
    app.vault.getAbstractFileByPath("Roman1/Édition/Versions envoyées/Lettre-1/Lettre.md"),
    "le nouvel envoi doit obtenir son propre sous-dossier suffixé"
  );
});

test("markSubmissionAsSent : pièce jointe introuvable dans le coffre — ignorée, jamais bloquante", async () => {
  const file = letterFile("Roman1/Édition/Soumissions/Lettre.md", "modele: commercial\nobjet: Soumission\n");
  const { app } = createFakeVault([file]);

  const result = await withNotices(() => markSubmissionAsSent(app, file, { pj: ["Introuvable.docx"] }));

  assert.equal(result.success, true);
});

test("markSubmissionAsSent : dossier_a_envoyer dangereux ignoré sans activer le fallback historique", async () => {
  const source = new TFile("Documents/A.pdf", "PDF");
  const file = letterFile("Soumissions/Lettre.md", "modele: commercial\nobjet: Soumission\n");
  const { app } = createFakeVault([source, file]);
  const result = await withNotices(() => markSubmissionAsSent(app, file, {
    dossier_a_envoyer: "../Escape",
    pj: [source.path],
  }));
  assert.equal(result.success, true);
  assert.ok(app.vault.getAbstractFileByPath("Versions envoyées/Lettre/Lettre.md"));
  assert.equal(app.vault.getAbstractFileByPath("Versions envoyées/Lettre/Pièces jointes"), null);
  assert.equal(app.vault.getAbstractFileByPath("../Escape"), null);
});

test("markSubmissionAsSent : archive la lettre source et tout le Dossier à envoyer sous le nom réel de la soumission", async () => {
  const submissionPath = "Roman1/Edition/Soumissions/La Traversée - Éditions du Vent";
  const packagePath = `${submissionPath}/Dossier à envoyer`;
  const submission = new TFolder(submissionPath, []);
  const packageFolder = new TFolder(packagePath, []);
  const letter = letterFile(`${submissionPath}/Lettre.md`, "modele: commercial\nobjet: Soumission\n");
  const manuscript = new TFile(`${packagePath}/Manuscrit - La Traversée.docx`, "DOCX manuscrit");
  const synopsis = new TFile(`${packagePath}/Synopsis.pdf`, "PDF synopsis");
  const { app } = createFakeVault([submission, packageFolder, letter, manuscript, synopsis]);

  const result = await withNotices(() => markSubmissionAsSent(app, letter, {
    dossier_a_envoyer: packagePath,
    pj: [manuscript.path, synopsis.path],
  }, { dateEnvoi: "2026-08-02", dateRelance: "2026-09-02" }));

  const archive = "Roman1/Edition/Versions envoyées/La Traversée - Éditions du Vent";
  assert.equal(result.success, true);
  assert.equal(result.folder, archive);
  assert.ok(app.vault.getAbstractFileByPath(`${archive}/Lettre.md`));
  assert.ok(app.vault.getAbstractFileByPath(`${archive}/Dossier à envoyer/Manuscrit - La Traversée.docx`));
  assert.ok(app.vault.getAbstractFileByPath(`${archive}/Dossier à envoyer/Synopsis.pdf`));
  assert.equal(app.vault.getAbstractFileByPath(`${archive}/Pièces jointes`), null);
  const suivi = app.metadataCache.getFileCache(letter).frontmatter.suivi;
  assert.equal(suivi.statut, "Envoyé");
  assert.equal(suivi.date_envoi, "2026-08-02");
  assert.equal(suivi.date_relance, "2026-09-02");
});

test("courrier-submission.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/services" : "../src/services";
  const source = await readFile(new URL(`${base}/courrier-submission.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/vault\.adapter\.\w+\(/.test(source));
});
