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

function archiveVault(entries) {
  const fixture = createFakeVault(entries);
  fixture.app.vault.readBinary = async file => file.binaryContent ?? new TextEncoder().encode(file.content).buffer;
  return fixture;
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
  const { app } = archiveVault([file]);

  await addPieceJointe(app, file, "B.md");
  await addPieceJointe(app, file, "A.docx");

  const cache = app.metadataCache.getFileCache(file);
  assert.deepEqual(cache.frontmatter.pj, ["A.docx", "B.md"]);
});

test("addPieceJointe : chemin vide ignoré", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n");
  const { app } = archiveVault([file]);
  const before = file.content;

  await addPieceJointe(app, file, "   ");

  assert.equal(file.content, before);
});

test("addPieceJointe : chemin dangereux ignoré", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n");
  const { app } = archiveVault([file]);
  await addPieceJointe(app, file, "../Escape.pdf");
  assert.equal(Object.hasOwn(app.metadataCache.getFileCache(file)?.frontmatter ?? {}, "pj"), false);
});

test("addPieceJointe : chemin normalisable stocké normalisé", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n");
  const { app } = archiveVault([file]);
  await addPieceJointe(app, file, "Documents//A.pdf");
  assert.deepEqual(app.metadataCache.getFileCache(file).frontmatter.pj, ["Documents/A.pdf"]);
});

test("removePieceJointe : retire un chemin, supprime la clé si la liste devient vide", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - A.docx\n");
  const { app } = archiveVault([file]);

  await removePieceJointe(app, file, "A.docx");

  const cache = app.metadataCache.getFileCache(file);
  assert.equal(Object.hasOwn(cache.frontmatter, "pj"), false);
});

test("removePieceJointe : ne retire que le chemin demandé, garde le reste", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - A.docx\n  - B.md\n");
  const { app } = archiveVault([file]);

  await removePieceJointe(app, file, "A.docx");

  const cache = app.metadataCache.getFileCache(file);
  assert.deepEqual(cache.frontmatter.pj, ["B.md"]);
});

test("removePieceJointe : cible normalisable retire la valeur normalisée", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - Documents/A.pdf\n");
  const { app } = archiveVault([file]);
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
  const { app } = archiveVault([pjFile, file]);

  const result = await withNotices(() => markSubmissionAsSent(app, file));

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
  const { app } = archiveVault([file, existingFolder, existingLetter]);

  await withNotices(() => markSubmissionAsSent(app, file));

  assert.equal(existingLetter.content, "Version déjà envoyée précédemment.", "l'envoi existant ne doit jamais être écrasé");
  assert.ok(
    app.vault.getAbstractFileByPath("Roman1/Édition/Versions envoyées/Lettre-1/Lettre.md"),
    "le nouvel envoi doit obtenir son propre sous-dossier suffixé"
  );
});

test("markSubmissionAsSent : pièce jointe introuvable dans le coffre — ignorée, jamais bloquante", async () => {
  const file = letterFile("Roman1/Édition/Soumissions/Lettre.md", "modele: commercial\nobjet: Soumission\npj: Introuvable.docx\n");
  const { app } = archiveVault([file]);

  const result = await withNotices(() => markSubmissionAsSent(app, file));

  assert.equal(result.success, true);
});

test("markSubmissionAsSent : dossier_a_envoyer dangereux ignoré sans activer le fallback historique", async () => {
  const source = new TFile("Documents/A.pdf", "PDF");
  const file = letterFile("Soumissions/Lettre.md", "modele: commercial\nobjet: Soumission\ndossier_a_envoyer: ../Escape\npj: Documents/A.pdf\n");
  const { app } = archiveVault([source, file]);
  const result = await withNotices(() => markSubmissionAsSent(app, file));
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
  const letter = letterFile(`${submissionPath}/Lettre.md`, `modele: commercial\nobjet: Soumission\ndossier_a_envoyer: ${packagePath}\n`);
  const manuscript = new TFile(`${packagePath}/Manuscrit - La Traversée.docx`, "DOCX manuscrit");
  const synopsis = new TFile(`${packagePath}/Synopsis.pdf`, "PDF synopsis");
  const { app } = archiveVault([submission, packageFolder, letter, manuscript, synopsis]);

  const result = await withNotices(() => markSubmissionAsSent(app, letter, { dateEnvoi: "2026-08-02", dateRelance: "2026-09-02" }));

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

async function editorialFixture() {
  const { stringifyYaml } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
  const project = "Roman";
  const edition = project + "/Edition";
  const folder = edition + "/Soumissions/Maison";
  const packet = folder + "/Dossier à envoyer";
  const source = edition + "/Pitch.md";
  const generic = edition + "/Lettre d’accompagnement.md";
  const plan = { name: "Dossier", projectRoot: project, sources: [source], letterSource: generic,
    format: "pdf", manuscript: "none", manuscriptDocx: false, identity: true };
  const fm = { modele: "commercial", projet: project, objet: "Roman", dossier_editorial: plan,
    dossier_a_envoyer: packet, dossier_attendu: ["01 - Lettre.pdf", "02 - Pitch.pdf"], suivi: { statut: "Brouillon" } };
  const letter = letterFile(folder + "/Lettre.md", stringifyYaml(fm));
  const pdf = new TFile(packet + "/02 - Pitch.pdf", "Deuxième PDF");
  const { app, files } = archiveVault([
    ...[project, edition, edition + "/Soumissions", folder, packet].map(path => new TFolder(path)),
    new TFile(source, "# Pitch"), new TFile(generic, "Texte générique"),
    letter, pdf, new TFile(packet + "/01 - Lettre.pdf", "Premier PDF"),
  ]);
  return { app, files, edition, folder, packet, source, generic, letter, pdf, fm };
}

test("l’archivage exclut les écritures d’un aperçu déjà ouvert et vérifie le paquet publié", async () => {
  const { openEditorialSubmission } = await import(modulePath("src/services/editorial-packet.js"));
  const { updateField } = await import(modulePath("src/utils/frontmatter.js"));
  const { app, files, letter, fm, pdf, edition } = await editorialFixture();
  let preview;
  app.plugins = { plugins: { feuillets: { api: { editorialPacket: { async open(_plan, options) { preview = options; } } } } } };
  await openEditorialSubmission(app, {}, letter, fm);
  let releaseWrite, writeStarted;
  const writing = new Promise(resolve => { writeStarted = resolve; });
  const write = preview.write(() => new Promise(resolve => { releaseWrite = resolve; writeStarted(); }));
  await writing;
  assert.equal((await markSubmissionAsSent(app, letter)).success, false);
  releaseWrite();
  assert.equal(await write, true);

  const copy = app.vault.copy;
  let finish, wait;
  const started = new Promise(resolve => { wait = resolve; });
  app.vault.copy = async (source, path) => {
    if (source === pdf) await new Promise(resolve => { finish = resolve; wait(); });
    return copy(source, path);
  };
  const send = markSubmissionAsSent(app, letter, { dateEnvoi: "2026-11-28" });
  await started;
  assert.equal((await markSubmissionAsSent(app, letter)).success, false);
  assert.equal(await preview.canWrite(), false);
  assert.equal(await preview.write(() => assert.fail("écriture pendant l’archivage")), false);
  await assert.rejects(updateField(app, letter, "objet", "Concurrent"), /archivage/);
  assert.ok(![...files.keys()].some(path => path.startsWith(edition + "/Versions envoyées/")));
  finish();
  const result = await send;
  assert.equal(result.success, true);
  assert.equal(files.get(result.folder + "/Dossier à envoyer/02 - Pitch.pdf").content, pdf.content);
  assert.equal(app.metadataCache.getFileCache(letter).frontmatter.dossier_archive, result.folder);
  assert.equal(await preview.write(() => assert.fail("écriture après archivage")), false);
  assert.ok(![...files.keys()].some(path => path.includes("Archivage en cours")));
});

test("une copie corrompue et un échec lors de la validation du suivi laissent le brouillon réessayable", async () => {
  const { app, files, letter, pdf, edition } = await editorialFixture();
  const copy = app.vault.copy;
  app.vault.copy = async (source, path) => {
    const target = await copy(source, path);
    if (source === pdf) target.content = "Corrompu";
    return target;
  };
  const archiveHasFiles = () => [...files.keys()].some(path => path.startsWith(edition + "/Versions envoyées/") || path.includes("Archivage en cours"));
  assert.match((await markSubmissionAsSent(app, letter)).message, /ne correspond pas/);
  assert.equal(archiveHasFiles(), false);
  app.vault.copy = copy;

  const process = app.vault.process;
  app.vault.process = async () => { throw new Error("Disque plein"); };
  assert.match((await markSubmissionAsSent(app, letter)).message, /Disque plein/);
  assert.equal(archiveHasFiles(), false);
  assert.equal(app.metadataCache.getFileCache(letter).frontmatter.suivi.statut, "Brouillon");
  app.vault.process = process;
  assert.equal((await markSubmissionAsSent(app, letter)).success, true);
});

test("le déplacement et le renommage suivent les sources des brouillons et préservent les références envoyées", async () => {
  const { remapSubmissionSources } = await import(modulePath("src/services/editorial-packet.js"));
  const { stringifyYaml } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
  const { app, files, edition, generic, source, letter, fm } = await editorialFixture();
  const sent = await app.vault.create(edition + "/Soumissions/Maison/Copie envoyée.md",
    "---\n" + stringifyYaml({ ...fm, suivi: {}, statut: "envoye", dossier_archive: edition + "/Versions envoyées/Maison" }) + "---\n");
  const before = sent.content;
  const documents = await app.vault.createFolder(edition + "/Documents");
  const newGeneric = documents.path + "/Modèle réutilisable.md";
  const newSource = documents.path + "/Synopsis.md";
  for (const [oldPath, newPath] of [[generic, newGeneric], [source, newSource]]) {
    await app.vault.rename(files.get(oldPath), newPath);
    await remapSubmissionSources(app, oldPath, newPath);
  }
  const current = app.metadataCache.getFileCache(letter).frontmatter;
  assert.equal(current.dossier_editorial.letterSource, newGeneric);
  assert.deepEqual(current.dossier_editorial.sources, [newSource]);
  assert.deepEqual(current.dossier_attendu, fm.dossier_attendu);
  assert.equal(sent.content, before);
});
