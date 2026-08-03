import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { nextChronoRef } = await import(modulePath("src/services/chrono.js"));

function createHost(chrono = {}) {
  let saveCount = 0;
  const host = {
    settings: { chrono },
    async saveSettings() { saveCount += 1; },
  };
  return { host, getSaveCount: () => saveCount };
}

test("nextChronoRef : première référence de l'année en cours démarre à 001", async () => {
  const { host } = createHost();
  const year = new Date().getFullYear();
  const ref = await nextChronoRef(host);
  assert.equal(ref, `${year}-001`);
  assert.equal(host.settings.chrono[year], 1);
});

test("nextChronoRef : incrémentation à chaque appel dans la même année", async () => {
  const { host } = createHost();
  const year = new Date().getFullYear();
  await nextChronoRef(host);
  await nextChronoRef(host);
  const third = await nextChronoRef(host);
  assert.equal(third, `${year}-003`);
  assert.equal(host.settings.chrono[year], 3);
});

test("nextChronoRef : persiste les réglages à chaque appel", async () => {
  const { host, getSaveCount } = createHost();
  await nextChronoRef(host);
  await nextChronoRef(host);
  assert.equal(getSaveCount(), 2);
});

test("nextChronoRef : changement d'année — le compteur d'une année antérieure n'est jamais touché, l'année courante repart de 001", async () => {
  const year = new Date().getFullYear();
  const previousYear = year - 1;
  const { host } = createHost({ [previousYear]: 42 });

  const ref = await nextChronoRef(host);

  assert.equal(ref, `${year}-001`, "l'année courante démarre à 001, indépendamment des compteurs d'années passées");
  assert.equal(host.settings.chrono[previousYear], 42, "le compteur de l'année précédente reste inchangé");
});

test("nextChronoRef : settings.chrono absent (undefined) est initialisé sans lever", async () => {
  const host = { settings: {}, async saveSettings() {} };
  const year = new Date().getFullYear();
  const ref = await nextChronoRef(host);
  assert.equal(ref, `${year}-001`);
});
