import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { buildCourrierSummary } = await import(modulePath("src/views/courrier-summary.js"));

test("buildCourrierSummary : courrier valide, tous les champs lus correctement", () => {
  const summary = buildCourrierSummary({
    modele: "administratif",
    destinataire: "Monsieur le Maire\nMairie de Ville",
    objet: "Demande de subvention",
    ref: "2026-001",
    date: "2 août 2026",
    suivi: { statut: "Envoyé", date_relance: "2026-09-01" },
  });

  assert.equal(summary.templateLabel, "Administratif officiel");
  assert.equal(summary.destinataire, "Monsieur le Maire", "seule la première ligne");
  assert.equal(summary.objet, "Demande de subvention");
  assert.equal(summary.ref, "2026-001");
  assert.equal(summary.date, "2 août 2026");
  assert.equal(summary.statut, "Envoyé");
  assert.equal(summary.relance, "2026-09-01");
  assert.deepEqual(summary.missingFields, []);
});

test("buildCourrierSummary : gabarit inconnu retombe sur administratif", () => {
  const summary = buildCourrierSummary({ modele: "inexistant", objet: "Test" });
  assert.equal(summary.templateLabel, "Administratif officiel");
});

test("buildCourrierSummary : statut par défaut 'Brouillon' quand absent", () => {
  const summary = buildCourrierSummary({ modele: "administratif", objet: "Test" });
  assert.equal(summary.statut, "Brouillon");
});

test("buildCourrierSummary : statut lu à la racine (compatibilité anciennes données, voir Lot 2)", () => {
  const summary = buildCourrierSummary({ modele: "administratif", objet: "Test", statut: "Traité" });
  assert.equal(summary.statut, "Traité");
});

test("buildCourrierSummary : relance absente donne une chaîne vide, pas 'undefined'", () => {
  const summary = buildCourrierSummary({ modele: "administratif", objet: "Test" });
  assert.equal(summary.relance, "");
});

test("buildCourrierSummary : champs manquants — reflète exactement validateBeforeExport (objet manquant)", () => {
  const summary = buildCourrierSummary({ modele: "administratif" });
  assert.deepEqual(summary.missingFields, ["Objet"]);
});

test("buildCourrierSummary : gabarit note — 'objet' et 'à' manquants tous les deux", () => {
  const summary = buildCourrierSummary({ modele: "note" });
  assert.deepEqual(summary.missingFields.sort(), ["Objet", "À"].sort());
});

test("buildCourrierSummary : destinataire absent donne une chaîne vide, ne lève pas", () => {
  const summary = buildCourrierSummary({ modele: "administratif", objet: "Test" });
  assert.equal(summary.destinataire, "");
});

test("buildCourrierSummary : n'écrit jamais dans l'objet frontmatter passé en entrée", () => {
  const fm = { modele: "administratif", objet: "Test" };
  const frozen = JSON.stringify(fm);
  buildCourrierSummary(fm);
  assert.equal(JSON.stringify(fm), frozen);
});
