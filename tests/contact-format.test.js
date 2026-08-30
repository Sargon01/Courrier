import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { buildContactBlock, formatContactAddressLines } = await import(modulePath("src/utils/contact-format.js"));

const baseContact = {
  prenom: "Jean",
  nom: "Dupont",
  organisation: "Exemple",
  fonction: "Directeur",
  adresse: "10 rue de la Paix",
  complement_adresse: "Bâtiment B",
  code_postal: "75002",
  ville: "Paris",
  pays: "France",
};

test("contact-format : rétrocompatibilité française sans region", () => {
  assert.equal(buildContactBlock(baseContact), "Jean Dupont\nExemple\nDirecteur\n10 rue de la Paix\nBâtiment B\n75002 Paris\nFrance");
});

test("contact-format : France avec region", () => {
  assert.deepEqual(formatContactAddressLines({ ...baseContact, region: "Île-de-France" }, "fr-FR"), [
    "10 rue de la Paix", "Bâtiment B", "75002 Paris", "Île-de-France", "France",
  ]);
});

test("contact-format : Royaume-Uni et États-Unis", () => {
  const contact = { adresse: "10 Example Street", complement_adresse: "Suite 4", ville: "London", region: "Greater London", code_postal: "SW1A 1AA", pays: "UNITED KINGDOM" };
  assert.deepEqual(formatContactAddressLines(contact, "en-GB"), ["10 Example Street", "Suite 4", "London", "Greater London", "SW1A 1AA", "UNITED KINGDOM"]);
  assert.deepEqual(formatContactAddressLines({ ville: "New York", region: "NY", code_postal: "10001" }, "en-US"), ["New York NY  10001"]);
  assert.deepEqual(formatContactAddressLines({ ville: "New York", code_postal: "10001" }, "en-US"), ["New York 10001"]);
  assert.deepEqual(formatContactAddressLines({ ville: "New York", region: "NY" }, "en-US"), ["New York NY"]);
});

test("contact-format : Allemagne et Espagne", () => {
  assert.deepEqual(formatContactAddressLines({ adresse: "Musterstraße 12", code_postal: "10115", ville: "Berlin", pays: "Deutschland" }, "de-DE"), ["Musterstraße 12", "10115 Berlin", "Deutschland"]);
  assert.deepEqual(formatContactAddressLines({ code_postal: "28013", ville: "Madrid", region: "MADRID", pays: "ESPAÑA" }, "es-ES"), ["28013 Madrid", "MADRID", "ESPAÑA"]);
});

test("contact-format : Turquie avec et sans région", () => {
  assert.deepEqual(formatContactAddressLines({ code_postal: "34710", ville: "Kadıköy", region: "İstanbul", pays: "TÜRKİYE" }, "tr-TR"), ["34710 Kadıköy / İstanbul", "TÜRKİYE"]);
  assert.deepEqual(formatContactAddressLines({ code_postal: "34710", ville: "Kadıköy" }, "tr-TR"), ["34710 Kadıköy"]);
  assert.deepEqual(formatContactAddressLines({ ville: "Kadıköy", region: "İstanbul" }, "tr-TR"), ["Kadıköy / İstanbul"]);
  assert.deepEqual(formatContactAddressLines({ region: "İstanbul" }, "tr-TR"), ["İstanbul"]);
});

test("contact-format : locale inconnue et valeurs vides replient vers le français sans muter le contact", () => {
  const contact = { ...baseContact, region: "", complement_adresse: "   ", pays: null };
  const snapshot = JSON.stringify(contact);
  assert.deepEqual(formatContactAddressLines(contact, "xx-XX"), ["10 rue de la Paix", "75002 Paris"]);
  assert.equal(JSON.stringify(contact), snapshot);
  assert.equal(buildContactBlock({ adresse: "  ", ville: "", region: "", pays: "" }, null), "");
});
