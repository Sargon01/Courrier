import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { sanitizeFileBaseName, assertSafeVaultPath, resolveExportPath, resolveFolderPath, UnsafeExportPathError } = await import(
  modulePath("src/export/export-path.js")
);
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");

// --- sanitizeFileBaseName ---

test("sanitizeFileBaseName : remplace les caractères interdits du système de fichiers", () => {
  assert.equal(sanitizeFileBaseName('Mairie / Service: "Test"'), "Mairie - Service- -Test-");
});

test("sanitizeFileBaseName : nom vide retombe sur le fallback par défaut", () => {
  assert.equal(sanitizeFileBaseName(""), "Courrier");
  assert.equal(sanitizeFileBaseName("   "), "Courrier");
});

test("sanitizeFileBaseName : accepte un fallback personnalisé", () => {
  assert.equal(sanitizeFileBaseName("", "Sans titre"), "Sans titre");
});

test("sanitizeFileBaseName : un nom déjà propre n'est pas altéré", () => {
  assert.equal(sanitizeFileBaseName("Demande de subvention 2026"), "Demande de subvention 2026");
});

// --- assertSafeVaultPath ---

test("assertSafeVaultPath : accepte un chemin relatif normal", () => {
  assert.doesNotThrow(() => assertSafeVaultPath("Courrier/Demande.docx"));
});

test("assertSafeVaultPath : rejette une traversée de répertoire n'importe où dans le chemin", () => {
  assert.throws(() => assertSafeVaultPath("../Escape.docx"), UnsafeExportPathError);
  assert.throws(() => assertSafeVaultPath("Courrier/../../Escape.docx"), UnsafeExportPathError);
  assert.throws(() => assertSafeVaultPath("Courrier/../Escape.docx"), UnsafeExportPathError);
});

test("assertSafeVaultPath : rejette un chemin absolu POSIX", () => {
  assert.throws(() => assertSafeVaultPath("/etc/passwd"), UnsafeExportPathError);
});

test("assertSafeVaultPath : rejette une lettre de lecteur Windows", () => {
  assert.throws(() => assertSafeVaultPath("C:\\Windows\\System32\\evil.docx"), UnsafeExportPathError);
});

test("export-path : réutilise le contrat de chemin sûr pour les dossiers et les séparateurs", () => {
  const { app } = createFakeVault([]);
  assert.equal(assertSafeVaultPath("A//B"), "A/B");
  assert.throws(() => resolveFolderPath(app, "../Escape", "Dossier"), UnsafeExportPathError);
  assert.throws(() => resolveFolderPath(app, "/tmp", "Dossier"), UnsafeExportPathError);
});

// --- resolveExportPath ---

test("resolveExportPath : chemin simple sans collision", () => {
  const { app } = createFakeVault([]);
  const path = resolveExportPath(app, "Courrier", "Demande", "docx");
  assert.equal(path, "Courrier/Demande.docx");
});

test("resolveExportPath : dossier vide (fichier à la racine du coffre)", () => {
  const { app } = createFakeVault([]);
  const path = resolveExportPath(app, "", "Demande", "docx");
  assert.equal(path, "Demande.docx");
});

test("resolveExportPath : collision — suffixe incrémental, jamais d'écrasement", () => {
  const existing1 = new TFile("Courrier/Demande.docx", "");
  const existing2 = new TFile("Courrier/Demande-1.docx", "");
  const { app } = createFakeVault([existing1, existing2]);

  const path = resolveExportPath(app, "Courrier", "Demande", "docx");

  assert.equal(path, "Courrier/Demande-2.docx");
});

test("resolveExportPath : nom de fichier nettoyé avant résolution", () => {
  const { app } = createFakeVault([]);
  const path = resolveExportPath(app, "Courrier", 'Nom: "dangereux"?', "docx");
  assert.equal(path, "Courrier/Nom- -dangereux--.docx");
});

test("resolveExportPath : rejette un dossier de destination hors du coffre", () => {
  const { app } = createFakeVault([]);
  assert.throws(() => resolveExportPath(app, "../Escape", "Demande", "docx"), UnsafeExportPathError);
});
