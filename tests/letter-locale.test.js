import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { DEFAULT_LETTER_LOCALE, LETTER_LOCALES, isLetterLocale, resolveLetterLocale } = await import(
  modulePath("src/services/letter-locale.js")
);

test("letter-locale : expose fr-FR par défaut et les six locales dans l'ordre", () => {
  assert.equal(DEFAULT_LETTER_LOCALE, "fr-FR");
  assert.deepEqual([...LETTER_LOCALES], ["fr-FR", "en-GB", "en-US", "de-DE", "es-ES", "tr-TR"]);
});

test("isLetterLocale : reconnaît uniquement les locales exactes", () => {
  for (const value of LETTER_LOCALES) assert.equal(isLetterLocale(value), true);
  for (const value of [undefined, null, "", "fr", "en", "FR-fr", "pt-BR", 42, {}]) {
    assert.equal(isLetterLocale(value), false);
  }
});

test("resolveLetterLocale : conserve les locales valides et replie les autres vers fr-FR", () => {
  for (const value of LETTER_LOCALES) assert.equal(resolveLetterLocale(value), value);
  assert.equal(resolveLetterLocale(undefined), "fr-FR");
  assert.equal(resolveLetterLocale("inconnue"), "fr-FR");
});
