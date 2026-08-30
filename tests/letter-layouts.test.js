import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { LETTER_LAYOUTS, getLetterLayout } = await import(modulePath("src/services/letter-layouts.js"));

const layoutKeys = ["fr-zoned", "uk-block", "us-full-block", "din5008-form-b", "es-classic", "tr-official", "tr-block", "note"];
const blockSequence = ["sender", "date", "recipient", "subject", "body", "signature"];

test("LETTER_LAYOUTS : contient exactement les huit profils", () => {
  assert.deepEqual(Object.keys(LETTER_LAYOUTS), layoutKeys);
  for (const key of layoutKeys) {
    const profile = LETTER_LAYOUTS[key];
    assert.equal(profile.id, key);
    for (const field of ["basis", "basisLabel", "page", "margins", "font", "body", "family"]) {
      assert.ok(profile[field] !== undefined, `${key}: ${field} absent`);
    }
  }
});

test("LETTER_LAYOUTS : pages A4 et Letter sont définies avec les dimensions exactes", () => {
  assert.deepEqual(LETTER_LAYOUTS["fr-zoned"].page, { name: "A4", widthMm: 210, heightMm: 297 });
  assert.deepEqual(LETTER_LAYOUTS["us-full-block"].page, { name: "Letter", widthMm: 215.9, heightMm: 279.4 });
  for (const key of layoutKeys.filter((key) => key !== "us-full-block")) assert.equal(LETTER_LAYOUTS[key].page.name, "A4");
});

test("getLetterLayout : résout les couples locale/type sans concaténer les identifiants", () => {
  const cases = [
    ["fr-FR", "administratif", "fr-zoned"],
    ["fr-FR", "commercial", "fr-zoned"],
    ["en-GB", "commercial", "uk-block"],
    ["en-US", "particulier", "us-full-block"],
    ["de-DE", "administratif", "din5008-form-b"],
    ["es-ES", "commercial", "es-classic"],
    ["tr-TR", "administratif", "tr-official"],
    ["tr-TR", "commercial", "tr-block"],
    ["tr-TR", "particulier", "tr-block"],
    ["xx-XX", "commercial", "fr-zoned"],
    [undefined, "administratif", "fr-zoned"],
  ];
  for (const [locale, template, expected] of cases) assert.equal(getLetterLayout(locale, template).id, expected);
  for (const locale of ["fr-FR", "en-US", "de-DE", "tr-TR"]) assert.equal(getLetterLayout(locale, "note").id, "note");
});

test("FR_ZONED_LAYOUT : conserve la géométrie et les valeurs historiques décrites", () => {
  const profile = LETTER_LAYOUTS["fr-zoned"];
  assert.equal(profile.family, "zoned");
  assert.deepEqual(profile.margins, { mode: "legacy-uniform", fallbackMm: 25 });
  assert.equal(profile.recipient.topGapMm, 30);
  assert.equal(profile.recipient.align, "right");
  assert.equal(profile.date.align, "right");
  assert.equal(profile.signature.align, "right");
  assert.deepEqual(profile.body, { align: "template", firstLineIndentMm: "template", paragraphGapMm: "template", blankLineBetweenParagraphs: "template" });
});

test("US_FULL_BLOCK_LAYOUT : utilise Letter et la séquence full block", () => {
  const profile = LETTER_LAYOUTS["us-full-block"];
  assert.equal(profile.family, "block");
  assert.deepEqual(profile.margins, { mode: "fixed", topMm: 25.4, rightMm: 25.4, bottomMm: 25.4, leftMm: 25.4 });
  assert.deepEqual(profile.sequence, blockSequence);
  assert.equal(profile.dateAlign, "left");
  assert.equal(profile.signatureAlign, "left");
  assert.equal(profile.body.firstLineIndentMm, 0);
  assert.equal(profile.body.blankLineBetweenParagraphs, true);
});

test("DIN5008_FORM_B_LAYOUT : expose les dimensions Form B exactes", () => {
  const profile = LETTER_LAYOUTS["din5008-form-b"];
  assert.equal(profile.family, "din5008");
  assert.deepEqual(profile.addressField, { leftMm: 25, topMm: 45, widthMm: 85, heightMm: 45, addressStartTopMm: 62.7 });
  assert.deepEqual(profile.informationBlock, { leftMm: 125, topMm: 50, widthMm: 75 });
  assert.equal(profile.subjectGapMm, 8);
  assert.equal(profile.signatureAlign, "left");
  assert.equal(profile.basis, "standard");
  assert.match(profile.basisLabel, /DIN 5008:2020/);
  assert.notEqual(profile.id, "Betreff:");
});

test("TR_OFFICIAL_LAYOUT : applique la politique officielle turque", () => {
  const profile = LETTER_LAYOUTS["tr-official"];
  assert.equal(profile.family, "tr-official");
  assert.deepEqual(profile.margins, { mode: "fixed", topMm: 15, rightMm: 15, bottomMm: 15, leftMm: 15 });
  assert.deepEqual(profile.font, { mode: "fixed", family: "Times New Roman", sizePt: 12 });
  assert.deepEqual(profile.body, { align: "both", firstLineIndentMm: 12.5, paragraphGapMm: 0, blankLineBetweenParagraphs: false });
  assert.equal(profile.metadataLayout, "number-left-date-right");
  assert.equal(profile.recipientAlign, "center");
  assert.equal(profile.footerContactRule, true);
  assert.equal(LETTER_LAYOUTS["tr-block"].font.mode, "user");
});

test("ES_CLASSIC_LAYOUT et NOTE_LAYOUT : conservent leurs familles et séquences", () => {
  const es = LETTER_LAYOUTS["es-classic"];
  assert.equal(es.family, "block");
  assert.deepEqual(es.sequence, ["sender", "recipient", "date", "subject", "body", "signature"]);
  assert.equal(es.dateAlign, "right");
  assert.equal(es.signatureAlign, "right");
  assert.equal(es.basis, "convention");
  const note = LETTER_LAYOUTS.note;
  assert.equal(note.family, "note");
  assert.equal(note.page.name, "A4");
  assert.deepEqual(note.margins, { mode: "legacy-uniform", fallbackMm: 25 });
  assert.deepEqual(note.body, { align: "template", firstLineIndentMm: "template", paragraphGapMm: "template", blankLineBetweenParagraphs: "template" });
});
