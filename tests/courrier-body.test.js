import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { insertFormuleAppel, insertFormulePolitesse } = await import(modulePath("src/services/courrier-body.js"));
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");

test("insertFormuleAppel : insère juste après la frontmatter, sans double ligne vide", async () => {
  const file = new TFile("Demande.md", "---\nmodele: administratif\n---\n\nCorps.");
  const { app } = createFakeVault([file]);

  await insertFormuleAppel(app, file, "Madame, Monsieur,");

  assert.equal(file.content, "---\nmodele: administratif\n---\nMadame, Monsieur,\n\nCorps.");
});

test("insertFormuleAppel : fichier sans frontmatter — insère en tête, sans lever", async () => {
  const file = new TFile("Brut.md", "Corps sans frontmatter.");
  const { app } = createFakeVault([file]);

  await insertFormuleAppel(app, file, "Madame, Monsieur,");

  assert.equal(file.content, "Madame, Monsieur,\n\nCorps sans frontmatter.");
});

test("insertFormulePolitesse : ajoutée en fin de fichier", async () => {
  const file = new TFile("Demande.md", "---\nmodele: administratif\n---\n\nCorps.");
  const { app } = createFakeVault([file]);

  await insertFormulePolitesse(app, file, "Veuillez agréer mes salutations.");

  assert.equal(file.content, "---\nmodele: administratif\n---\n\nCorps.\n\nVeuillez agréer mes salutations.");
});

test("courrier-body.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/services" : "../src/services";
  const source = await readFile(new URL(`${base}/courrier-body.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
});
