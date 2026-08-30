import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { FORMULES_APPEL, FORMULES_POLITESSE } = await import(modulePath("src/constants.js"));
const { LETTER_PROFILES, getLetterProfile, formatLetterDate, formatPlaceDateLine } = await import(modulePath("src/services/letter-profiles.js"));

test("letter-profiles : les six profils sont présents dans l'ordre attendu", () => {
  assert.deepEqual(Object.keys(LETTER_PROFILES), ["fr-FR", "en-GB", "en-US", "de-DE", "es-ES", "tr-TR"]);
  for (const [key, profile] of Object.entries(LETTER_PROFILES)) assert.equal(key, profile.locale);
});

test("letter-profiles : le profil français réutilise les formules historiques", () => {
  assert.strictEqual(LETTER_PROFILES["fr-FR"].salutations, FORMULES_APPEL);
  assert.strictEqual(LETTER_PROFILES["fr-FR"].closings, FORMULES_POLITESSE);
  assert.equal(LETTER_PROFILES["fr-FR"].defaultSubjectPrefix, "Objet :");
});

test("letter-profiles : suggestions nationales et sujets", () => {
  assert.equal(LETTER_PROFILES["en-GB"].defaultSubjectPrefix, "Re:");
  assert.ok(LETTER_PROFILES["en-GB"].salutations.includes("Dear Sir or Madam,"));
  assert.ok(LETTER_PROFILES["en-GB"].closings.includes("Yours faithfully,"));
  assert.ok(LETTER_PROFILES["en-US"].salutations.includes("Dear Sir or Madam:"));
  assert.ok(LETTER_PROFILES["en-US"].closings.includes("Sincerely,"));
  assert.equal(LETTER_PROFILES["de-DE"].defaultSubjectPrefix, null);
  assert.ok(LETTER_PROFILES["de-DE"].salutations.includes("Sehr geehrte Damen und Herren,"));
  assert.ok(LETTER_PROFILES["de-DE"].closings.includes("Mit freundlichen Grüßen"));
  assert.doesNotMatch("Mit freundlichen Grüßen", /[,\.]$/);
  assert.equal(LETTER_PROFILES["es-ES"].defaultSubjectPrefix, "Asunto:");
  assert.ok(LETTER_PROFILES["es-ES"].salutations.every((value) => value.endsWith(":")));
  assert.equal(LETTER_PROFILES["tr-TR"].defaultSubjectPrefix, "Konu:");
  assert.ok(LETTER_PROFILES["tr-TR"].salutations.includes("Sayın Yetkili,"));
  assert.ok(LETTER_PROFILES["tr-TR"].closings.includes("Saygılarımla,"));
});

test("letter-profiles : libellés documentaires exacts pour les six profils", () => {
  assert.deepEqual(LETTER_PROFILES["fr-FR"].noteLabels, { from: "DE :", to: "À :", date: "DATE :", subject: "OBJET :" });
  assert.deepEqual(
    Object.fromEntries(Object.entries(LETTER_PROFILES).map(([locale, profile]) => [locale, {
      reference: profile.referencePrefix,
      attachments: profile.attachmentsPrefix,
      handledBy: profile.handledByPrefix,
      underCover: profile.underCoverPrefix,
    }])),
    {
      "fr-FR": { reference: "Réf. :", attachments: "PJ :", handledBy: "Dossier suivi par :", underCover: "S/C de " },
      "en-GB": { reference: "Ref:", attachments: "Encl.:", handledBy: "Contact:", underCover: "Through:" },
      "en-US": { reference: "Ref:", attachments: "Enclosures:", handledBy: "Contact:", underCover: "Through:" },
      "de-DE": { reference: "Zeichen:", attachments: "Anlagen:", handledBy: "Kontakt:", underCover: "Über:" },
      "es-ES": { reference: "Ref.:", attachments: "Adjuntos:", handledBy: "Contacto:", underCover: "Por conducto de:" },
      "tr-TR": { reference: "Sayı:", attachments: "Ek:", handledBy: "İrtibat:", underCover: "Aracılığıyla:" },
    },
  );
  assert.deepEqual(LETTER_PROFILES["en-GB"].noteLabels, { from: "FROM:", to: "TO:", date: "DATE:", subject: "SUBJECT:" });
  assert.deepEqual(LETTER_PROFILES["en-US"].noteLabels, LETTER_PROFILES["en-GB"].noteLabels);
  assert.deepEqual(LETTER_PROFILES["de-DE"].noteLabels, { from: "VON:", to: "AN:", date: "DATUM:", subject: "THEMA:" });
  assert.deepEqual(LETTER_PROFILES["es-ES"].noteLabels, { from: "DE:", to: "PARA:", date: "FECHA:", subject: "ASUNTO:" });
  assert.deepEqual(LETTER_PROFILES["tr-TR"].noteLabels, { from: "KİMDEN:", to: "KİME:", date: "TARİH:", subject: "KONU:" });
  assert.equal(LETTER_PROFILES["de-DE"].defaultSubjectPrefix, null);
  assert.notEqual(LETTER_PROFILES["de-DE"].defaultSubjectPrefix, "Betreff:");
});

test("getLetterProfile : utilise le profil français par défaut", () => {
  assert.equal(getLetterProfile(undefined).locale, "fr-FR");
  assert.equal(getLetterProfile("xx-XX").locale, "fr-FR");
  assert.equal(getLetterProfile("en-US").locale, "en-US");
});

test("formatLetterDate : formate le 30 août 2026 dans les six locales", () => {
  const date = new Date(2026, 7, 30, 12, 0, 0);
  assert.equal(formatLetterDate(date, "fr-FR"), "30 août 2026");
  assert.equal(formatLetterDate(date, "en-GB"), "30 August 2026");
  assert.equal(formatLetterDate(date, "en-US"), "August 30, 2026");
  assert.equal(formatLetterDate(date, "de-DE"), "30. August 2026");
  assert.equal(formatLetterDate(date, "es-ES"), "30 de agosto de 2026");
  assert.equal(formatLetterDate(date, "tr-TR"), "30 Ağustos 2026");
  assert.equal(formatLetterDate(date, undefined), "30 août 2026");
  assert.equal(formatLetterDate(new Date(Number.NaN), "en-US"), "");
});

test("formatPlaceDateLine : applique la construction française ou neutre selon la locale", () => {
  assert.equal(formatPlaceDateLine("Volvic", "30 août 2026", "fr-FR"), "Fait à Volvic, le 30 août 2026");
  assert.equal(formatPlaceDateLine("", "30 août 2026", "fr-FR"), "Le 30 août 2026");
  assert.equal(formatPlaceDateLine("Volvic", "", "fr-FR"), "Fait à Volvic");
  assert.equal(formatPlaceDateLine("", "", "fr-FR"), "");
  assert.equal(formatPlaceDateLine("London", "30 August 2026", "en-GB"), "London, 30 August 2026");
  assert.equal(formatPlaceDateLine("New York", "August 30, 2026", "en-US"), "New York, August 30, 2026");
  assert.equal(formatPlaceDateLine("Berlin", "30. August 2026", "de-DE"), "Berlin, 30. August 2026");
  assert.equal(formatPlaceDateLine("Madrid", "30 de agosto de 2026", "es-ES"), "Madrid, 30 de agosto de 2026");
  assert.equal(formatPlaceDateLine("İstanbul", "30 Ağustos 2026", "tr-TR"), "İstanbul, 30 Ağustos 2026");
  assert.equal(formatPlaceDateLine("  Volvic  ", "  30 août 2026  ", undefined), "Fait à Volvic, le 30 août 2026");
  assert.equal(formatPlaceDateLine("Volvic", "30 août 2026", "xx-XX"), "Fait à Volvic, le 30 août 2026");
});
