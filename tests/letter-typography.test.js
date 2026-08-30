import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { cleanLetterTypography } = await import(modulePath("src/utils/letter-typography.js"));
const { cleanFrenchTypography } = await import(modulePath("src/utils/french-typography.js"));

test("cleanLetterTypography : français réutilise exactement cleanFrenchTypography", () => {
  const value = "Objet: test?";
  assert.equal(cleanLetterTypography(value, "fr-FR"), cleanFrenchTypography(value));
});

test("cleanLetterTypography : les cinq autres locales restent strictement inchangées", () => {
  assert.equal(cleanLetterTypography("Re: John's request?", "en-US"), "Re: John's request?");
  assert.equal(cleanLetterTypography("Subject: John's letter", "en-GB"), "Subject: John's letter");
  assert.equal(cleanLetterTypography("Betreff: Prüfung?", "de-DE"), "Betreff: Prüfung?");
  assert.equal(cleanLetterTypography("Estimado señor: ¿Cómo está?", "es-ES"), "Estimado señor: ¿Cómo está?");
  assert.equal(cleanLetterTypography("Konu: Görüşme?", "tr-TR"), "Konu: Görüşme?");
});

test("cleanLetterTypography : locale inconnue replie vers le français et les valeurs absentes sont vides", () => {
  assert.equal(cleanLetterTypography("Objet: test?", "xx-XX"), cleanFrenchTypography("Objet: test?"));
  assert.equal(cleanLetterTypography(undefined, "en-US"), "");
  assert.equal(cleanLetterTypography(null, "fr-FR"), "");
  assert.equal(cleanLetterTypography("", "de-DE"), "");
});
