import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { validateBeforeExport } = await import(modulePath("src/services/validation.js"));
const { TEMPLATES } = await import(modulePath("src/constants.js"));

test("validateBeforeExport : renvoie une liste vide quand tous les champs requis sont présents", () => {
  const fm = { objet: "Demande de subvention" };
  assert.deepEqual(validateBeforeExport(fm, TEMPLATES.administratif), []);
});

test("validateBeforeExport : signale 'objet' manquant (requis sur tous les gabarits)", () => {
  const fm = {};
  const missing = validateBeforeExport(fm, TEMPLATES.administratif);
  assert.deepEqual(missing, ["Objet"]);
});

test("validateBeforeExport : liste claire des libellés manquants (pas les clés techniques)", () => {
  // Le gabarit note a deux champs requis : objet et a ("À").
  const fm = {};
  const missing = validateBeforeExport(fm, TEMPLATES.note);
  assert.deepEqual(missing.sort(), ["Objet", "À"].sort());
});

test("validateBeforeExport : un champ requis présent mais vide compte comme manquant", () => {
  const fm = { objet: "" };
  const missing = validateBeforeExport(fm, TEMPLATES.administratif);
  assert.deepEqual(missing, ["Objet"]);
});

test("validateBeforeExport : les champs non requis absents ne sont jamais signalés", () => {
  const fm = { objet: "Présent" };
  // administratif a de nombreux champs optionnels (lieu, mentions, pj…),
  // aucun ne doit apparaître même absent de fm.
  assert.deepEqual(validateBeforeExport(fm, TEMPLATES.administratif), []);
});

test("validateBeforeExport : gabarit note — 'a' manquant seul (objet déjà présent)", () => {
  const fm = { objet: "Consignes de service" };
  assert.deepEqual(validateBeforeExport(fm, TEMPLATES.note), ["À"]);
});
