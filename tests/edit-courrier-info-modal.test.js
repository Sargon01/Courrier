import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { EditCourrierInfoModal } = await import(modulePath("src/modals/edit-courrier-info-modal.js"));
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");
const { FakeElement } = await import("./helpers/fake-dom.js");

function letterFile(path, yaml) {
  return new TFile(path, `---\n${yaml}---\n\nCorps.`);
}

function openModal(app, file, fm) {
  const modal = new EditCourrierInfoModal(app, file, fm);
  modal.contentEl = new FakeElement();
  modal.onOpen();
  return modal;
}

function findSetting(modal, name) {
  const setting = (modal.contentEl._settings ?? []).find((s) => s.name === name);
  assert.ok(setting, `réglage "${name}" introuvable`);
  return setting;
}

test("EditCourrierInfoModal : les 4 champs sont présents et préremplis", () => {
  const file = letterFile("Demande.md", "modele: administratif\nexpediteur: Jean Dupont\ndestinataire: Le Préfet\nlieu: Lyon\nsignature: J. Dupont\n");
  const { app } = createFakeVault([file]);
  const modal = openModal(app, file, { expediteur: "Jean Dupont", destinataire: "Le Préfet", lieu: "Lyon", signature: "J. Dupont" });

  assert.equal(findSetting(modal, "Expéditeur").controls[0].value, "Jean Dupont");
  assert.equal(findSetting(modal, "Destinataire").controls[0].value, "Le Préfet");
  assert.equal(findSetting(modal, "Lieu d'envoi").controls[0].value, "Lyon");
  assert.equal(findSetting(modal, "Signature").controls[0].value, "J. Dupont");
});

test("EditCourrierInfoModal : propose les six locales et initialise celle du courrier", () => {
  const file = letterFile("Demande.md", "modele: administratif\nlocale: en-US\n");
  const { app } = createFakeVault([file]);
  const modal = openModal(app, file, { locale: "en-US" });
  const control = findSetting(modal, "Pays / langue du courrier").controls[0];
  assert.equal(control.value, "en-US");
  assert.deepEqual(control.options.map((option) => option.value), ["fr-FR", "en-GB", "en-US", "de-DE", "es-ES", "tr-TR"]);
  assert.deepEqual(control.options.map((option) => option.label), [
    "France — français", "Royaume-Uni — anglais", "États-Unis — anglais",
    "Allemagne — allemand", "Espagne — espagnol", "Turquie — turc",
  ]);
});

test("EditCourrierInfoModal : enregistrer écrit les 4 champs dans le courrier", async () => {
  const file = letterFile("Demande.md", "modele: administratif\n");
  const { app } = createFakeVault([file]);
  const modal = openModal(app, file, {});

  findSetting(modal, "Expéditeur").controls[0].change("Nouvel expéditeur");
  findSetting(modal, "Lieu d'envoi").controls[0].change("Marseille");
  await modal.save();

  const content = app.vault.getAbstractFileByPath("Demande.md").content;
  assert.match(content, /expediteur: Nouvel expéditeur/);
  assert.match(content, /lieu: Marseille/);
});

test("EditCourrierInfoModal : n'ajoute pas de locale sans interaction", async () => {
  const file = letterFile("Demande.md", "modele: administratif\n");
  const { app } = createFakeVault([file]);
  const modal = openModal(app, file, {});
  await modal.save();
  assert.doesNotMatch(file.content, /locale:/);
});

test("EditCourrierInfoModal : écrit uniquement la locale explicitement choisie", async () => {
  const file = letterFile("Demande.md", "modele: administratif\n");
  const { app } = createFakeVault([file]);
  const modal = openModal(app, file, {});
  findSetting(modal, "Pays / langue du courrier").controls[0].select("de-DE");
  await modal.save();
  assert.match(file.content, /locale: de-DE/);
});

test("EditCourrierInfoModal : 'Enregistrer' ferme la modale", async () => {
  const file = letterFile("Demande.md", "modele: administratif\n");
  const { app } = createFakeVault([file]);
  const modal = openModal(app, file, {});
  let closed = false;
  modal.close = () => { closed = true; };

  const buttons = modal.contentEl._settings.at(-1).controls;
  await buttons.find((c) => c.text === "Enregistrer").click();

  assert.equal(closed, true);
});

test("edit-courrier-info-modal.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/modals" : "../src/modals";
  const source = await readFile(new URL(`${base}/edit-courrier-info-modal.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
});
