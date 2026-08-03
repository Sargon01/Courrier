import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { buildCourrierIndex, isOverdue } = await import(modulePath("src/services/courrier-index.js"));
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");

function settingsWith(overrides = {}) {
  return { contactsFolder: "Ressources/Contacts", modelesFolder: "Ressources/Modeles", archiveFolder: "Archives", chrono: {}, fontFamily: "Garamond", fontSize: "22", marginDxa: "1417", ...overrides };
}

function letterFile(path, yaml) {
  return new TFile(path, `---\n${yaml}---\n\nCorps.`);
}

// --- détection des courriers valides / exclusion des .md ordinaires ---

test("buildCourrierIndex : détecte les fichiers .md avec un champ 'modele'", () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app } = createFakeVault([file]);

  const rows = buildCourrierIndex(app, settingsWith());

  assert.equal(rows.length, 1);
  assert.equal(rows[0].objet, "Test");
});

test("buildCourrierIndex : exclut les fichiers .md ordinaires sans champ 'modele'", () => {
  const note = new TFile("Notes/Idée.md", "---\ntitre: Une idée\n---\n\nCorps.");
  const { app } = createFakeVault([note]);

  const rows = buildCourrierIndex(app, settingsWith());

  assert.equal(rows.length, 0);
});

test("buildCourrierIndex : exclut les fichiers .md sans frontmatter du tout", () => {
  const note = new TFile("Notes/Brut.md", "Juste du texte.");
  const { app } = createFakeVault([note]);

  assert.deepEqual(buildCourrierIndex(app, settingsWith()), []);
});

test("buildCourrierIndex : exclut les fichiers sous modelesFolder et contactsFolder", () => {
  const template = letterFile("Ressources/Modeles/Gabarit.md", "modele: administratif\nobjet: Gabarit\n");
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: M. Dupont\n---\n");
  const real = letterFile("Demande.md", "modele: administratif\nobjet: Vraie demande\n");
  const { app } = createFakeVault([template, contact, real]);

  const rows = buildCourrierIndex(app, settingsWith());

  assert.equal(rows.length, 1);
  assert.equal(rows[0].objet, "Vraie demande");
});

// --- champs de chaque ligne ---

test("buildCourrierIndex : ligne complète — type, destinataire (1ère ligne), objet, référence, statut, relance", () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Demande de subvention\nref: 2026-001\ndate: 2 août 2026\n");
  const { app, setFrontmatter } = createFakeVault([file]);
  // `destinataire` multi-lignes : injecté directement dans le cache (voir
  // setFrontmatter) plutôt qu'au format texte, que le parseur YAML
  // simplifié du stub ne reconstituerait pas correctement sur plusieurs
  // lignes physiques.
  setFrontmatter("Demande.md", {
    modele: "administratif",
    objet: "Demande de subvention",
    ref: "2026-001",
    date: "2 août 2026",
    destinataire: "Monsieur le Maire\nMairie de Ville",
    suivi: { statut: "Envoyé", date_relance: "2026-09-01" },
  });

  const [row] = buildCourrierIndex(app, settingsWith());

  assert.equal(row.modeleLabel, "Administratif officiel");
  assert.equal(row.date, "2 août 2026");
  assert.equal(row.destinataire, "Monsieur le Maire");
  assert.equal(row.objet, "Demande de subvention");
  assert.equal(row.ref, "2026-001");
  assert.equal(row.statut, "Envoyé");
  assert.equal(row.relance, "2026-09-01");
});

test("buildCourrierIndex : statut par défaut 'Brouillon' quand absent", () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app } = createFakeVault([file]);
  assert.equal(buildCourrierIndex(app, settingsWith())[0].statut, "Brouillon");
});

test("buildCourrierIndex : gabarit non reconnu — exclu de l'index (Lot 13, voir AUDIT-FIDELITE.md — évite les faux positifs type notes Feuillets)", () => {
  const file = letterFile("Demande.md", "modele: type-inexistant\nobjet: Test\n");
  const { app } = createFakeVault([file]);

  const rows = buildCourrierIndex(app, settingsWith());

  assert.deepEqual(rows, []);
});

// --- courrier incomplet, sans planter ---

test("buildCourrierIndex : courrier incomplet (objet manquant) affiché quand même, marqué incomplet", () => {
  const file = letterFile("Demande.md", "modele: administratif\n");
  const { app } = createFakeVault([file]);

  const [row] = buildCourrierIndex(app, settingsWith());

  assert.equal(row.incomplete, true);
  assert.equal(row.objet, "");
  assert.equal(row.destinataire, "");
});

test("buildCourrierIndex : courrier complet n'est pas marqué incomplet", () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test complet\n");
  const { app } = createFakeVault([file]);
  assert.equal(buildCourrierIndex(app, settingsWith())[0].incomplete, false);
});

test("buildCourrierIndex : plusieurs courriers, certains incomplets ou avec un gabarit inconnu — aucun ne fait planter la construction de l'index", () => {
  const valid = letterFile("A.md", "modele: administratif\nobjet: Valide\n");
  const incomplete = letterFile("B.md", "modele: administratif\n");
  const unknownType = letterFile("C.md", "modele: mystere\nobjet: Test\n");
  const { app } = createFakeVault([valid, incomplete, unknownType]);

  const rows = buildCourrierIndex(app, settingsWith());

  // Le gabarit inconnu ("mystere") n'est plus indexé du tout (Lot 13) —
  // seuls les 2 courriers à gabarit reconnu restent.
  assert.equal(rows.length, 2);
});

// --- isOverdue ---

test("isOverdue : relance passée et statut non terminal -> en retard", () => {
  const row = { relance: "2020-01-01", statut: "Envoyé" };
  assert.equal(isOverdue(row, "2026-01-01"), true);
});

test("isOverdue : relance passée mais statut terminal (Répondu/Classé, Lot 10) -> jamais en retard", () => {
  for (const statut of ["Répondu", "Classé"]) {
    assert.equal(isOverdue({ relance: "2020-01-01", statut }, "2026-01-01"), false, statut);
  }
});

test("isOverdue : pas de relance -> jamais en retard", () => {
  assert.equal(isOverdue({ relance: "", statut: "Envoyé" }, "2026-01-01"), false);
});

test("isOverdue : relance future -> pas encore en retard", () => {
  assert.equal(isOverdue({ relance: "2099-01-01", statut: "Envoyé" }, "2026-01-01"), false);
});

// --- absence d'API Electron/Node/privées ---

test("courrier-index.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/services" : "../src/services";
  const source = await readFile(new URL(`${base}/courrier-index.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
  assert.ok(!/child_process/.test(source));
});
