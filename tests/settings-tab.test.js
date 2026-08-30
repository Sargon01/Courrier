import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { CourrierSettingTab } = await import(modulePath("src/settings-tab.js"));

function createTab() {
  return new CourrierSettingTab({}, { settings: {}, saveSettings: async () => {} });
}

function groups() {
  return createTab().getSettingDefinitions();
}

function allDefinitions() {
  return groups().flatMap((group) => group.items ?? []);
}

function control(key) {
  return allDefinitions().find((definition) => definition.control?.key === key)?.control;
}

test("CourrierSettingTab : expose la configuration déclarative Obsidian 1.13", () => {
  assert.equal(typeof createTab().getSettingDefinitions, "function");
  assert.deepEqual(groups().map((group) => group.heading), ["Dossiers", "Design d'exportation (docx)", "Expéditeur par défaut"]);
});

test("CourrierSettingTab : ne définit plus display ni l'ancienne construction impérative", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src" : "../src";
  const source = await readFile(new URL(`${base}/settings-tab.ts`, import.meta.url), "utf8");
  assert.doesNotMatch(source, /display\(\): void|textSetting|new Setting/);
});

test("CourrierSettingTab : chaque clé éditable apparaît une seule fois, sans chrono", () => {
  const keys = allDefinitions().map((definition) => definition.control?.key).filter(Boolean);
  const expected = [
    "contactsFolder", "modelesFolder", "archiveFolder", "fontFamily", "fontSize",
    "expediteurNom", "expediteurOrganisation", "expediteurAdresse", "expediteurComplement",
    "expediteurCodePostal", "expediteurVille", "expediteurPays", "expediteurLieuSignature",
    "expediteurEnTeteImage", "expediteurSignatureImage",
  ];
  assert.deepEqual([...new Set(keys)], expected);
  assert.equal(keys.includes("chrono"), false);
  for (const key of expected) assert.equal(keys.filter((candidate) => candidate === key).length, 1);
});

test("CourrierSettingTab : types des contrôles et validateurs de chemins", () => {
  for (const key of ["contactsFolder", "modelesFolder", "archiveFolder"]) {
    assert.equal(control(key).type, "folder");
    assert.equal(typeof control(key).validate, "function");
  }
  assert.equal(control("fontFamily").type, "text");
  assert.equal(control("fontSize").type, "text");
  for (const key of ["expediteurEnTeteImage", "expediteurSignatureImage"]) {
    assert.equal(control(key).type, "file");
    assert.equal(typeof control(key).validate, "function");
  }
});

test("CourrierSettingTab : validate accepte les chemins valides et rejette les chemins dangereux", () => {
  const validate = control("contactsFolder").validate;
  assert.equal(validate(""), undefined);
  assert.equal(validate("Ressources/Contacts"), undefined);
  assert.match(validate("../Escape"), /chemin situé dans le coffre/);
  assert.match(validate("/tmp/test"), /chemin situé dans le coffre/);
});
