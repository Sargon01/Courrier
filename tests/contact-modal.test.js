import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { ContactModal } = await import(modulePath("src/modals/contact-modal.js"));
const { CONTACT_FIELDS } = await import(modulePath("src/constants.js"));
const { FakeElement } = await import("./helpers/fake-dom.js");
const { createFakeVault } = await import("./helpers/fake-vault.js");

function openModal(app, contact, onSave) {
  const modal = new ContactModal(app, contact, onSave);
  modal.contentEl = new FakeElement();
  modal.onOpen();
  return modal;
}

function findSetting(modal, name) {
  const setting = (modal.contentEl._settings ?? []).find((s) => s.name === name);
  assert.ok(setting, `réglage "${name}" introuvable dans la modale`);
  return setting;
}

test("ContactModal : un champ par entrée de CONTACT_FIELDS", () => {
  const { app } = createFakeVault([]);
  const modal = openModal(app, null, () => {});

  for (const field of CONTACT_FIELDS) {
    findSetting(modal, field.label);
  }
});

test("ContactModal : titre 'Nouveau contact' pour un contact vide, 'Modifier le contact' pour un contact existant", () => {
  const { app } = createFakeVault([]);
  const blank = openModal(app, null, () => {});
  assert.ok(blank.contentEl.children.some((c) => c.tag === "h3" && c.text === "Nouveau contact"));

  const existing = openModal(app, { nom: "Dupont", _filePath: "X.md" }, () => {});
  assert.ok(existing.contentEl.children.some((c) => c.tag === "h3" && c.text === "Modifier le contact"));
});

test("ContactModal : préremplit les champs à partir du contact fourni", () => {
  const { app } = createFakeVault([]);
  const modal = openModal(app, { nom: "Dupont", ville: "Lyon" }, () => {});

  assert.equal(findSetting(modal, "Nom").controls[0].value, "Dupont");
  assert.equal(findSetting(modal, "Ville").controls[0].value, "Lyon");
  assert.equal(findSetting(modal, "Prénom").controls[0].value, "");
});

test("ContactModal : 'Enregistrer' appelle onSave avec les valeurs saisies (rognées) et ferme la modale", async () => {
  const { app } = createFakeVault([]);
  let saved = null;
  const modal = openModal(app, null, (contact) => {
    saved = contact;
  });
  let closed = false;
  modal.close = () => { closed = true; };

  findSetting(modal, "Nom").controls[0].change("  Dupont  ");
  findSetting(modal, "Ville").controls[0].change("Lyon");

  const buttons = modal.contentEl._settings.at(-1).controls;
  const saveBtn = buttons.find((c) => c.text === "Enregistrer");
  await saveBtn.click();

  assert.equal(saved.nom, "Dupont");
  assert.equal(saved.ville, "Lyon");
  assert.equal(closed, true);
});

test("ContactModal : 'Annuler' ferme la modale sans appeler onSave", () => {
  const { app } = createFakeVault([]);
  let saveCalls = 0;
  const modal = openModal(app, null, () => { saveCalls += 1; });
  let closed = false;
  modal.close = () => { closed = true; };

  const buttons = modal.contentEl._settings.at(-1).controls;
  const cancelBtn = buttons.find((c) => c.text === "Annuler");
  cancelBtn.click();

  assert.equal(saveCalls, 0);
  assert.equal(closed, true);
});

test("contact-modal.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/modals" : "../src/modals";
  const source = await readFile(new URL(`${base}/contact-modal.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
});
