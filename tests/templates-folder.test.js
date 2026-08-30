import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { getTextTemplates } = await import(modulePath("src/services/templates-folder.js"));
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");

function settingsWith(modelesFolder = "Ressources/Modeles") {
  return { contactsFolder: "Ressources/Contacts", modelesFolder, archiveFolder: "Archives", chrono: {}, fontFamily: "Garamond", fontSize: "22", marginDxa: "1417" };
}

test("getTextTemplates : dossier absent renvoie une liste vide sans lever", () => {
  const { app } = createFakeVault([]);
  assert.deepEqual(getTextTemplates(app, settingsWith()), []);
});

test("getTextTemplates : lit les modèles à la racine du dossier configuré", () => {
  const root = new TFolder("Ressources/Modeles", []);
  const a = new TFile("Ressources/Modeles/Accusé de réception.md", "");
  const b = new TFile("Ressources/Modeles/Relance.md", "");
  const { app } = createFakeVault([root, a, b]);

  const templates = getTextTemplates(app, settingsWith());

  assert.equal(templates.length, 2);
  assert.deepEqual(templates.map((t) => t.name).sort(), ["Accusé de réception", "Relance"]);
  assert.deepEqual(templates.map((t) => t.displayName).sort(), ["Accusé de réception", "Relance"]);
});

test("getTextTemplates : lecture récursive — le displayName concatène les sous-dossiers avec ' / '", () => {
  const root = new TFolder("Ressources/Modeles", []);
  const sub = new TFolder("Ressources/Modeles/Urbanisme", []);
  const file = new TFile("Ressources/Modeles/Urbanisme/Permis de construire.md", "");
  const { app } = createFakeVault([root, sub, file]);

  const [template] = getTextTemplates(app, settingsWith());

  assert.equal(template.name, "Permis de construire");
  assert.equal(template.displayName, "Urbanisme / Permis de construire");
  assert.equal(template.path, "Ressources/Modeles/Urbanisme/Permis de construire.md");
});

test("getTextTemplates : deux niveaux de sous-dossiers imbriqués", () => {
  const root = new TFolder("Ressources/Modeles", []);
  const sub1 = new TFolder("Ressources/Modeles/Urbanisme", []);
  const sub2 = new TFolder("Ressources/Modeles/Urbanisme/Permis", []);
  const file = new TFile("Ressources/Modeles/Urbanisme/Permis/Type A.md", "");
  const { app } = createFakeVault([root, sub1, sub2, file]);

  const [template] = getTextTemplates(app, settingsWith());
  assert.equal(template.displayName, "Urbanisme / Permis / Type A");
});

test("getTextTemplates : exclut les fichiers non Markdown du dossier des modèles", () => {
  const root = new TFolder("Ressources/Modeles", []);
  const md = new TFile("Ressources/Modeles/Relance.md", "");
  const other = new TFile("Ressources/Modeles/logo.png", "");
  const { app } = createFakeVault([root, md, other]);

  const templates = getTextTemplates(app, settingsWith());
  assert.equal(templates.length, 1);
  assert.equal(templates[0].name, "Relance");
});

test("getTextTemplates : un fichier au chemin configuré comme modelesFolder (pas un dossier) renvoie une liste vide", () => {
  const notAFolder = new TFile("Ressources/Modeles", "");
  const { app } = createFakeVault([notAFolder]);
  assert.deepEqual(getTextTemplates(app, settingsWith()), []);
});

test("getTextTemplates : dossier dangereux ignoré", () => {
  const { app } = createFakeVault([]);
  assert.deepEqual(getTextTemplates(app, settingsWith("../Escape")), []);
  assert.deepEqual(getTextTemplates(app, settingsWith("/tmp/Templates")), []);
});

test("getTextTemplates : forme normalisable retrouve le dossier réel", () => {
  const root = new TFolder("Ressources/Modeles", []);
  const file = new TFile("Ressources/Modeles/Relance.md", "");
  const { app } = createFakeVault([root, file]);
  assert.equal(getTextTemplates(app, settingsWith("Ressources//Modeles"))[0].path, "Ressources/Modeles/Relance.md");
});
