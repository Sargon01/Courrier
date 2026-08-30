import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { TEMPLATES, FIELD_META, CONTACT_FIELDS, FORMULES_APPEL, FORMULES_POLITESSE, STATUTS } = await import(modulePath("src/constants.js"));

test("TEMPLATES : les 4 gabarits et leurs clés sont conservés (voir INVENTORY.md §3)", () => {
  assert.deepEqual(Object.keys(TEMPLATES), ["administratif", "commercial", "particulier", "note"]);
});

test("TEMPLATES.administratif : champs et style fidèles à reference/main.js", () => {
  assert.deepEqual(TEMPLATES.administratif.fields, [
    "en_tete_image", "expediteur", "destinataire", "sous_couvert", "mentions", "lieu", "date", "objet", "ref", "pj", "suivi_par", "signature", "signature_image",
  ]);
  assert.deepEqual(TEMPLATES.administratif.style, { alinea: true, align: "both", lineSpacing: 276, paraSpacingAfter: 0, bodyBlankLine: true });
  assert.equal(TEMPLATES.administratif.color, "#4a7fd6");
});

test("TEMPLATES.note : seul gabarit avec style.isNote et sans champ 'ref'", () => {
  assert.equal(TEMPLATES.note.style.isNote, true);
  assert.ok(!TEMPLATES.note.fields.includes("ref"), "le gabarit note n'a pas de référence chrono (voir INVENTORY.md §10)");
});

test("FIELD_META : seuls 'objet' et 'a' sont required (voir INVENTORY.md §3)", () => {
  const required = Object.entries(FIELD_META).filter(([, meta]) => meta.required).map(([key]) => key);
  assert.deepEqual(required.sort(), ["a", "objet"]);
});

test("FORMULES_APPEL et FORMULES_POLITESSE : nombre d'entrées fidèle à l'original", () => {
  assert.equal(FORMULES_APPEL.length, 8);
  assert.equal(FORMULES_POLITESSE.length, 5);
});

test("STATUTS : liste redéfinie au Lot 10 (écart assumé avec reference/main.js — voir constants.ts)", () => {
  assert.deepEqual(STATUTS, ["Brouillon", "À envoyer", "Envoyé", "En attente", "Répondu", "Classé"]);
});

test("CONTACT_FIELDS : region est facultatif entre ville et pays", () => {
  const keys = CONTACT_FIELDS.map((field) => field.key);
  assert.equal(keys.indexOf("region"), keys.indexOf("ville") + 1);
  assert.equal(keys.indexOf("region"), keys.indexOf("pays") - 1);
  assert.notEqual(CONTACT_FIELDS.find((field) => field.key === "region").required, true);
  assert.deepEqual(CONTACT_FIELDS.filter((field) => field.required).map((field) => field.key), ["nom", "adresse", "code_postal", "ville"]);
});
