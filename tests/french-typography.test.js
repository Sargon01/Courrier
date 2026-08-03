import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { cleanFrenchTypography } = await import(modulePath("src/utils/french-typography.js"));

const NBSP = " ";
const NNBSP = " ";

test("cleanFrenchTypography : entrée vide/falsy renvoie une chaîne vide", () => {
  assert.equal(cleanFrenchTypography(""), "");
  assert.equal(cleanFrenchTypography(null), "");
  assert.equal(cleanFrenchTypography(undefined), "");
});

test("cleanFrenchTypography : apostrophe droite convertie en apostrophe typographique", () => {
  assert.equal(cleanFrenchTypography("l'objet"), "l’objet");
});

test("cleanFrenchTypography : tirets doubles/triples convertis en tirets typographiques (motif \\b--\\b, exige un caractère de mot de part et d'autre — un tiret entouré d'espaces ne matche pas)", () => {
  assert.equal(cleanFrenchTypography("mot--autre mot"), "mot–autre mot");
  assert.equal(cleanFrenchTypography("mot---autre mot"), "mot—autre mot");
  assert.equal(cleanFrenchTypography("mot --autre-- mot"), "mot --autre-- mot", "entouré d'espaces : \\b ne matche pas, inchangé (comportement d'origine)");
});

test("cleanFrenchTypography : points de suspension convertis (motif \\b...\\b, même contrainte d'adjacence)", () => {
  assert.equal(cleanFrenchTypography("Et ainsi...c'est fini"), "Et ainsi…c’est fini");
});

test("cleanFrenchTypography : espace fine insécable avant ; ! ? (colle directement le mot à la ponctuation)", () => {
  // Le motif ([\wÀ-ÿ…!?.])([;:!?]) exige que la ponctuation soit
  // immédiatement collée au caractère précédent — une entrée déjà espacée
  // ("Bonjour !") ne matche pas et reste inchangée (espace normale conservée).
  assert.equal(cleanFrenchTypography("Bonjour!"), `Bonjour${NNBSP}!`);
  assert.equal(cleanFrenchTypography("Vraiment?"), `Vraiment${NNBSP}?`);
  assert.equal(cleanFrenchTypography("Premièrement;"), `Premièrement${NNBSP};`);
});

test("cleanFrenchTypography : espace insécable normale avant :", () => {
  assert.equal(cleanFrenchTypography("Objet:"), `Objet${NBSP}:`);
});

test("cleanFrenchTypography : guillemets droits convertis en guillemets français avec espaces insécables", () => {
  assert.equal(cleanFrenchTypography('Il a dit "bonjour"'), `Il a dit «${NBSP}bonjour${NBSP}»`);
});

test("cleanFrenchTypography : caractères sans motif à corriger restent inchangés", () => {
  assert.equal(cleanFrenchTypography("Texte simple sans ponctuation particulière"), "Texte simple sans ponctuation particulière");
});
