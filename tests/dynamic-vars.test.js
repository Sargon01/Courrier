import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { replaceDynamicVars } = await import(modulePath("src/utils/dynamic-vars.js"));

test("replaceDynamicVars : texte vide renvoie une chaîne vide", () => {
  assert.equal(replaceDynamicVars("", {}), "");
  assert.equal(replaceDynamicVars(null, {}), "");
});

test("replaceDynamicVars : résout un chemin simple", () => {
  assert.equal(replaceDynamicVars("Bonjour {{nom}}", { nom: "Camille" }), "Bonjour Camille");
});

test("replaceDynamicVars : résout un chemin imbriqué", () => {
  assert.equal(
    replaceDynamicVars("Cher {{destinataire.nom}}", { destinataire: { nom: "M. Dupont" } }),
    "Cher M. Dupont"
  );
});

test("replaceDynamicVars : jeton non résolu reste inchangé dans le texte", () => {
  assert.equal(replaceDynamicVars("{{inconnu}}", { nom: "Camille" }), "{{inconnu}}");
  assert.equal(replaceDynamicVars("{{destinataire.inconnu}}", { destinataire: {} }), "{{destinataire.inconnu}}");
});

test("replaceDynamicVars : valeur résolue mais falsy donne une chaîne vide", () => {
  assert.equal(replaceDynamicVars("[{{vide}}]", { vide: "" }), "[]");
  assert.equal(replaceDynamicVars("[{{zero}}]", { zero: 0 }), "[]");
});

test("replaceDynamicVars : plusieurs jetons dans le même texte", () => {
  assert.equal(
    replaceDynamicVars("{{a}} et {{b}}", { a: "un", b: "deux" }),
    "un et deux"
  );
});
