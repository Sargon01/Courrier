import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { resolveEffectiveBodyLayout, resolveEffectiveLetterFont, splitFirstLineBlock } = await import(modulePath("src/export/layout-runtime.js"));
const { FR_ZONED_LAYOUT, US_FULL_BLOCK_LAYOUT, DIN5008_FORM_B_LAYOUT, TR_OFFICIAL_LAYOUT } = await import(modulePath("src/services/letter-layouts.js"));

const templateStyle = { alinea: true, align: "both", lineSpacing: 276, paraSpacingAfter: 120, bodyBlankLine: true, font: "Garamond" };

test("resolveEffectiveBodyLayout : template et overrides internationaux", () => {
  assert.deepEqual(resolveEffectiveBodyLayout(FR_ZONED_LAYOUT, templateStyle), {
    align: "both", firstLineIndentMm: (567 / 1440) * 25.4, paragraphGapMm: (120 / 1440) * 25.4, blankLineBetweenParagraphs: true,
  });
  assert.deepEqual(resolveEffectiveBodyLayout(US_FULL_BLOCK_LAYOUT, templateStyle), {
    align: "left", firstLineIndentMm: 0, paragraphGapMm: 4, blankLineBetweenParagraphs: true,
  });
  assert.deepEqual(resolveEffectiveBodyLayout(DIN5008_FORM_B_LAYOUT, templateStyle), {
    align: "left", firstLineIndentMm: 0, paragraphGapMm: 4, blankLineBetweenParagraphs: true,
  });
  assert.deepEqual(resolveEffectiveBodyLayout(TR_OFFICIAL_LAYOUT, templateStyle), {
    align: "both", firstLineIndentMm: 12.5, paragraphGapMm: 0, blankLineBetweenParagraphs: false,
  });
});

test("resolveEffectiveLetterFont : respecte la police fixe ou les réglages utilisateur", () => {
  assert.deepEqual(resolveEffectiveLetterFont(FR_ZONED_LAYOUT, " Garamond ", "22"), { family: "Garamond", sizePt: 11, sizeHalfPoints: "22" });
  assert.deepEqual(resolveEffectiveLetterFont(FR_ZONED_LAYOUT, "", "abc"), { family: "Garamond", sizePt: 11, sizeHalfPoints: "22" });
  assert.deepEqual(resolveEffectiveLetterFont(TR_OFFICIAL_LAYOUT, "Arial", "18"), { family: "Times New Roman", sizePt: 12, sizeHalfPoints: "24" });
});

test("splitFirstLineBlock : sépare la première ligne en supprimant seulement les vides extérieurs", () => {
  assert.deepEqual(splitFirstLineBlock("\n\nInstitution\nAdresse\n\n"), { firstLine: "Institution", remainingLines: "Adresse" });
  assert.deepEqual(splitFirstLineBlock(""), { firstLine: "", remainingLines: "" });
});
