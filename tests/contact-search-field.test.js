import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { ContactSearchField } = await import(modulePath("src/views/contact-search-field.js"));
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");
const { FakeElement, allElements } = await import("./helpers/fake-dom.js");
const { DEFAULT_SETTINGS } = await import(modulePath("src/types.js"));

function letterFile(path) {
  return new TFile(path, "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
}

function contactFile(path, frontmatter) {
  return new TFile(path, `---\n${frontmatter}---\n\nContact.`);
}

function makeField(locale) {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Ada.md", "prenom: Ada\nnom: Lovelace\nadresse: 12 Computing Street\nville: New York\nregion: NY\ncode_postal: 10001\npays: USA\nlocale_courrier: tr-TR\n");
  folder.children.push(contact);
  const file = letterFile("Demande.md");
  const { app } = createFakeVault([folder, contact, file]);
  const field = new ContactSearchField(app, file, { ...DEFAULT_SETTINGS, contactsFolder: "Ressources/Contacts" }, "destinataire", {}, locale);
  const container = new FakeElement();
  field.render(container, "");
  return { field, contact, container };
}

test("ContactSearchField : sans locale conserve le format français historique", async () => {
  const { field, contact, container } = makeField(undefined);
  await field.pickContact({ prenom: "Ada", nom: "Lovelace", adresse: "12 Computing Street", ville: "New York", region: "NY", code_postal: "10001", pays: "USA", locale_courrier: "tr-TR", _filePath: contact.path });
  const textarea = allElements(container).find((el) => el.tag === "textarea");
  assert.match(textarea.value, /10001 New York/);
  assert.match(textarea.value, /NY/);
});

test("ContactSearchField : utilise la locale du document et ignore locale_courrier", async () => {
  const { field, contact, container } = makeField("en-US");
  await field.pickContact({ prenom: "Ada", nom: "Lovelace", adresse: "12 Computing Street", ville: "New York", region: "NY", code_postal: "10001", pays: "USA", locale_courrier: "tr-TR", _filePath: contact.path });
  const textarea = allElements(container).find((el) => el.tag === "textarea");
  assert.match(textarea.value, /New York NY  10001/);
  assert.doesNotMatch(textarea.value, /10001 New York/);
});

test("ContactSearchField : formate une adresse selon la locale turque du document", async () => {
  const { field, contact, container } = makeField("tr-TR");
  await field.pickContact({ prenom: "Mehmet", nom: "Yılmaz", adresse: "Moda Cad. No: 10", ville: "Kadıköy", region: "İstanbul", code_postal: "34710", pays: "Türkiye", _filePath: contact.path });
  const textarea = allElements(container).find((el) => el.tag === "textarea");
  assert.match(textarea.value, /34710 Kadıköy \/ İstanbul/);
});
