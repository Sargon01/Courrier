import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { ConfirmModal } = await import(modulePath("src/modals/confirm-modal.js"));
const { FakeElement } = await import("./helpers/fake-dom.js");
const { createFakeVault } = await import("./helpers/fake-vault.js");

function openModal(app, message, confirmLabel, onConfirm) {
  const modal = new ConfirmModal(app, message, confirmLabel, onConfirm);
  modal.contentEl = new FakeElement();
  modal.onOpen();
  return modal;
}

test("ConfirmModal : affiche le message fourni", () => {
  const { app } = createFakeVault([]);
  const modal = openModal(app, "Supprimer définitivement Dupont ?", "Supprimer", () => {});
  assert.ok(modal.contentEl.children.some((c) => c.tag === "p" && c.text === "Supprimer définitivement Dupont ?"));
});

test("ConfirmModal : cliquer sur le bouton de confirmation appelle onConfirm et ferme la modale (suppression avec confirmation)", async () => {
  const { app } = createFakeVault([]);
  let confirmed = false;
  const modal = openModal(app, "Supprimer ?", "Supprimer", () => { confirmed = true; });
  let closed = false;
  modal.close = () => { closed = true; };

  const confirmBtn = modal.contentEl._settings.at(-1).controls.find((c) => c.text === "Supprimer");
  assert.equal(confirmBtn.destructive, true);
  assert.equal(confirmBtn.warning, undefined);
  confirmBtn.click();

  assert.equal(confirmed, true);
  assert.equal(closed, true);
});

test("ConfirmModal : une promesse de confirmation rejetée reste gérée après fermeture", async () => {
  const { app } = createFakeVault([]);
  let calls = 0;
  const modal = openModal(app, "Supprimer ?", "Supprimer", async () => { calls++; throw new Error("échec simulé"); });
  const confirmBtn = modal.contentEl._settings.at(-1).controls.find((c) => c.text === "Supprimer");
  await assert.doesNotReject(async () => confirmBtn.click());
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(calls, 1);
});

test("ConfirmModal : cliquer sur 'Annuler' n'appelle jamais onConfirm (annulation de suppression)", () => {
  const { app } = createFakeVault([]);
  let confirmed = false;
  const modal = openModal(app, "Supprimer ?", "Supprimer", () => { confirmed = true; });
  let closed = false;
  modal.close = () => { closed = true; };

  const cancelBtn = modal.contentEl._settings.at(-1).controls.find((c) => c.text === "Annuler");
  cancelBtn.click();

  assert.equal(confirmed, false);
  assert.equal(closed, true);
});

test("confirm-modal.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/modals" : "../src/modals";
  const source = await readFile(new URL(`${base}/confirm-modal.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
});
