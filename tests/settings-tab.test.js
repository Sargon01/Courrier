import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { CourrierSettingTab } = await import(modulePath("src/settings-tab.js"));
const { DEFAULT_SETTINGS } = await import(modulePath("src/types.js"));
const { FakeElement } = await import("./helpers/fake-dom.js");

function createPlugin(overrides = {}) {
  const saved = [];
  return {
    app: {},
    manifest: {},
    settings: { ...DEFAULT_SETTINGS, ...overrides },
    async saveSettings() {
      saved.push({ ...this.settings });
    },
    _saved: saved,
  };
}

function openTab(plugin) {
  const tab = new CourrierSettingTab({}, plugin);
  tab.containerEl = new FakeElement();
  tab.display();
  return tab;
}

function findSetting(tab, name) {
  const setting = (tab.containerEl._settings ?? []).find((s) => s.name === name);
  assert.ok(setting, `réglage "${name}" introuvable`);
  return setting;
}

test("CourrierSettingTab : les 3 dossiers et police/taille sont présents (port fidèle de l'original)", () => {
  const tab = openTab(createPlugin());
  for (const name of ["Dossier des contacts", "Dossier des textes types (modèles)", "Dossier des archives", "Police de caractères", "Taille de la police"]) {
    findSetting(tab, name);
  }
});

test("CourrierSettingTab : les 10 champs d'identité d'expéditeur sont présents (Lot 13, nouveau par rapport à l'original)", () => {
  const tab = openTab(createPlugin());
  for (const name of [
    "Nom", "Organisation", "Adresse", "Complément d'adresse", "Code postal", "Ville", "Pays (facultatif)",
    "Lieu de signature", "Image d'en-tête (chemin, facultatif)", "Image de signature (chemin, facultatif)",
  ]) {
    findSetting(tab, name);
  }
});

test("CourrierSettingTab : les valeurs actuelles des réglages sont préremplies", () => {
  const plugin = createPlugin({ expediteurNom: "Mairie de Ville", contactsFolder: "Contacts perso" });
  const tab = openTab(plugin);

  assert.equal(findSetting(tab, "Nom").controls[0].value, "Mairie de Ville");
  assert.equal(findSetting(tab, "Dossier des contacts").controls[0].value, "Contacts perso");
});

test("CourrierSettingTab : modifier un champ met à jour les réglages et les persiste", async () => {
  const plugin = createPlugin();
  const tab = openTab(plugin);

  const nomControl = findSetting(tab, "Nom").controls[0];
  await nomControl.change("Mairie de Test");

  assert.equal(plugin.settings.expediteurNom, "Mairie de Test");
  assert.equal(plugin._saved.length, 1);
});

test("settings-tab.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src" : "../src";
  const source = await readFile(new URL(`${base}/settings-tab.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
});
