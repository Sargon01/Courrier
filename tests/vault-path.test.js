import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { UnsafeVaultPathError, normalizeSafeVaultPath, tryNormalizeSafeVaultPath } = await import(
  modulePath("src/utils/vault-path.js")
);

test("normalizeSafeVaultPath : accepte la racine et les chemins Vault valides", () => {
  assert.equal(normalizeSafeVaultPath(""), "");
  assert.equal(normalizeSafeVaultPath("Ressources/Contacts"), "Ressources/Contacts");
  assert.equal(normalizeSafeVaultPath("Ressources\\\\Contacts///2026"), "Ressources/Contacts/2026");
});

test("normalizeSafeVaultPath : rejette les chemins absolus POSIX et Windows", () => {
  for (const value of ["/etc/passwd", "\\\\server", "C:\\Windows", "C:/Windows", "C:foo"]) {
    assert.throws(() => normalizeSafeVaultPath(value), UnsafeVaultPathError);
  }
});

test("normalizeSafeVaultPath : rejette les URI, le NUL et les traversées", () => {
  for (const value of ["../Escape", "A/../Escape", "A\\\\..\\\\Escape", "file://document", "https://example.test", "A\0B"]) {
    assert.throws(() => normalizeSafeVaultPath(value), UnsafeVaultPathError);
  }
});

test("tryNormalizeSafeVaultPath : retourne le chemin valide et ignore le chemin dangereux", () => {
  assert.equal(tryNormalizeSafeVaultPath("A//B"), "A/B");
  assert.equal(tryNormalizeSafeVaultPath("../Escape"), null);
});
