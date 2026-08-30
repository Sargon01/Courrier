import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { buildStandalonePrintDocument } = await import(modulePath("src/export/print-document.js"));
const { FR_ZONED_LAYOUT } = await import(modulePath("src/services/letter-layouts.js"));
const { mmToTwips, resolvePageGeometry } = await import(modulePath("src/export/layout-geometry.js"));

test("buildStandalonePrintDocument : produit un @page A4 avec les marges du réglage historique", () => {
  const html = buildStandalonePrintDocument("<div>Test</div>", FR_ZONED_LAYOUT, "1417");
  const geometry = resolvePageGeometry(FR_ZONED_LAYOUT, "1417");
  assert.match(html, /<!doctype html>/i);
  assert.match(html, new RegExp(`size: ${geometry.widthMm}mm ${geometry.heightMm}mm`));
  assert.match(html, new RegExp(`margin: ${geometry.topMm}mm ${geometry.rightMm}mm ${geometry.bottomMm}mm ${geometry.leftMm}mm`));
  assert.equal(mmToTwips(geometry.leftMm), 1417);
  assert.doesNotMatch(html, /margin:\s*2cm/);
});

test("buildStandalonePrintDocument : lang reprend la locale contrôlée du document", () => {
  assert.match(buildStandalonePrintDocument("", FR_ZONED_LAYOUT, "1417", "fr-FR"), /<html lang="fr-FR">/);
  assert.match(buildStandalonePrintDocument("", FR_ZONED_LAYOUT, "1417", "en-US"), /<html lang="en-US">/);
  assert.match(buildStandalonePrintDocument("", FR_ZONED_LAYOUT, "1417", "de-DE"), /<html lang="de-DE">/);
  assert.match(buildStandalonePrintDocument("", FR_ZONED_LAYOUT, "1417", "tr-TR"), /<html lang="tr-TR">/);
  assert.doesNotMatch(buildStandalonePrintDocument("", FR_ZONED_LAYOUT, "1417", "fr-FR"), /lang="fr"/);
});
