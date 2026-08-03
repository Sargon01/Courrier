import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { updateStatut, setRelance, clearRelance } = await import(modulePath("src/services/courrier-suivi.js"));
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");

function letterFile(path, yaml, body = "Corps du courrier.\n\nDeuxième paragraphe.") {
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

// --- lecture / changement de statut ---

test("updateStatut : change le statut et l'écrit sous suivi.statut", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  statut: Brouillon\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test", suivi: { statut: "Brouillon" } });

  const result = await withNotices(() => updateStatut(app, file, "Envoyé"));

  assert.deepEqual(result, { success: true, changed: true });
  assert.match(file.content, /statut: Envoyé/);
});

test("updateStatut : met à jour 'updated' quand le statut change", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test" });

  assert.ok(!/updated:/.test(file.content));
  await withNotices(() => updateStatut(app, file, "Envoyé"));
  assert.match(file.content, /updated:/);
});

test("updateStatut : aucune réécriture si le statut est déjà celui demandé", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  statut: Envoyé\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test", suivi: { statut: "Envoyé" } });
  const before = file.content;

  const result = await withNotices(() => updateStatut(app, file, "Envoyé"));

  assert.deepEqual(result, { success: true, changed: false });
  assert.equal(file.content, before, "le fichier ne doit pas être réécrit");
  assert.ok(!/updated:/.test(file.content), "'updated' ne doit pas être touché si rien ne change");
});

// --- relance : définir / modifier / supprimer ---

test("setRelance : définit une nouvelle relance sous suivi.date_relance", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test" });

  const result = await withNotices(() => setRelance(app, file, "2026-09-01"));

  assert.deepEqual(result, { success: true, changed: true });
  assert.match(file.content, /date_relance: 2026-09-01/);
});

test("setRelance : modifie une relance déjà existante", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  date_relance: 2026-01-01\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test", suivi: { date_relance: "2026-01-01" } });

  const result = await withNotices(() => setRelance(app, file, "2026-09-01"));

  assert.deepEqual(result, { success: true, changed: true });
  assert.match(file.content, /date_relance: 2026-09-01/);
  assert.ok(!/2026-01-01/.test(file.content));
});

test("setRelance : aucune réécriture si la date demandée est déjà celle enregistrée", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  date_relance: 2026-09-01\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test", suivi: { date_relance: "2026-09-01" } });
  const before = file.content;

  const result = await withNotices(() => setRelance(app, file, "2026-09-01"));

  assert.deepEqual(result, { success: true, changed: false });
  assert.equal(file.content, before);
});

test("clearRelance : supprime la relance existante (clé retirée, pas de chaîne vide)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  date_relance: 2026-09-01\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test", suivi: { date_relance: "2026-09-01" } });

  const result = await withNotices(() => clearRelance(app, file));

  assert.deepEqual(result, { success: true, changed: true });
  assert.ok(!/date_relance/.test(file.content), "la clé doit être retirée, pas laissée vide");
});

test("clearRelance : aucune réécriture si aucune relance n'existe déjà", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test" });
  const before = file.content;

  const result = await withNotices(() => clearRelance(app, file));

  assert.deepEqual(result, { success: true, changed: false });
  assert.equal(file.content, before);
});

// --- préservation du corps et des propriétés YAML inconnues ---

test("updateStatut : préserve intégralement le corps du courrier", async () => {
  const body = "Corps du courrier.\n\nDeuxième paragraphe.\n\n- une liste\n- deux";
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", body);
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test" });

  await withNotices(() => updateStatut(app, file, "Envoyé"));

  assert.ok(file.content.includes(body));
});

test("setRelance : préserve les propriétés YAML inconnues du plugin", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nma_propriete_perso: valeur importante\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test", ma_propriete_perso: "valeur importante" });

  await withNotices(() => setRelance(app, file, "2026-09-01"));

  assert.match(file.content, /ma_propriete_perso: valeur importante/);
});

// --- refus propre sans courrier valide ---

test("updateStatut : refuse proprement un fichier sans champ 'modele' (pas un courrier)", async () => {
  const note = new TFile("Notes/Idée.md", "---\ntitre: Une idée\n---\n\nCorps.");
  const { app, setFrontmatter } = createFakeVault([note]);
  setFrontmatter("Notes/Idée.md", { titre: "Une idée" });
  const before = note.content;

  const result = await withNotices(() => updateStatut(app, note, "Envoyé"));

  assert.equal(result.success, false);
  assert.match(result.message, /pas reconnu comme un courrier/);
  assert.equal(note.content, before, "aucune écriture ne doit avoir eu lieu");
});

test("setRelance : refuse proprement un fichier sans frontmatter du tout", async () => {
  const note = new TFile("Brut.md", "Juste du texte.");
  const { app } = createFakeVault([note]);

  const result = await withNotices(() => setRelance(app, note, "2026-09-01"));

  assert.equal(result.success, false);
});

// --- gestion d'erreur d'écriture ---

test("updateStatut : erreur d'écriture gérée proprement (pas de plantage, message clair)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test" });
  app.fileManager.processFrontMatter = async () => {
    throw new Error("échec simulé d'écriture");
  };

  const result = await withNotices(() => updateStatut(app, file, "Envoyé"));

  assert.equal(result.success, false);
  assert.match(result.message, /échec simulé d'écriture/);
});

// --- notices ---

test("updateStatut : notice de succès affichée avec le nouveau statut", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  setFrontmatter("Demande.md", { modele: "administratif", objet: "Test" });

  const notices = await withNotices(async (n) => {
    await updateStatut(app, file, "Envoyé");
    return n;
  });

  assert.ok(notices.some((m) => /Envoyé/.test(m)));
});

// --- absence d'API Electron/Node/privées ---

test("courrier-suivi.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/services" : "../src/services";
  const source = await readFile(new URL(`${base}/courrier-suivi.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
  assert.ok(!/child_process/.test(source));
  assert.ok(!/vault\.adapter\.\w+\(/.test(source));
});
