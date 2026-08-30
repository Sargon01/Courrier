import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { mmToTwips, twipsToMm, resolvePageGeometry, resolveZonedGeometry } = await import(modulePath("src/export/layout-geometry.js"));
const { FR_ZONED_LAYOUT, US_FULL_BLOCK_LAYOUT } = await import(modulePath("src/services/letter-layouts.js"));

test("layout-geometry : convertit mm et twips selon la formule canonique", () => {
  assert.equal(mmToTwips(25.4), 1440);
  assert.equal(mmToTwips(210), 11906);
  assert.equal(mmToTwips(297), 16838);
  assert.equal(twipsToMm(1440), 25.4);
});

test("resolvePageGeometry : convertit la marge historique et retrouve 1417 twips", () => {
  const geometry = resolvePageGeometry(FR_ZONED_LAYOUT, "1417");
  assert.equal(mmToTwips(geometry.leftMm), 1417);
  assert.equal(mmToTwips(geometry.topMm), 1417);
  assert.equal(mmToTwips(geometry.rightMm), 1417);
  assert.equal(mmToTwips(geometry.bottomMm), 1417);
  assert.equal(geometry.contentWidthMm, 210 - geometry.leftMm - geometry.rightMm);
});

test("resolvePageGeometry : utilise le fallback legacy pour une marge invalide", () => {
  const geometry = resolvePageGeometry(FR_ZONED_LAYOUT, "invalide");
  assert.equal(geometry.leftMm, 25);
  assert.equal(geometry.topMm, 25);
});

test("resolvePageGeometry : respecte les marges fixes indépendamment du réglage", () => {
  const geometry = resolvePageGeometry(US_FULL_BLOCK_LAYOUT, "1417");
  assert.deepEqual([geometry.topMm, geometry.rightMm, geometry.bottomMm, geometry.leftMm], [25.4, 25.4, 25.4, 25.4]);
});

test("resolveZonedGeometry : conserve les zones françaises et évite les valeurs négatives", () => {
  const page = resolvePageGeometry(FR_ZONED_LAYOUT, "1417");
  const geometry = resolveZonedGeometry(FR_ZONED_LAYOUT, page);
  assert.equal(geometry.senderWidthMm, 80);
  assert.equal(geometry.recipientWidthMm, 76);
  assert.ok(Math.abs(geometry.middleWidthMm - 4) < 0.1);

  const narrowPage = { ...page, contentWidthMm: 20 };
  const narrow = resolveZonedGeometry(FR_ZONED_LAYOUT, narrowPage);
  assert.ok(narrow.senderWidthMm >= 0 && narrow.recipientWidthMm >= 0 && narrow.middleWidthMm >= 0);
});
