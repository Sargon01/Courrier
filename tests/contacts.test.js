import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { ensureContactsFolder, getContactsFromFolder, saveContactToFile, updateContactFile, deleteContactFile } = await import(
  modulePath("src/services/contacts.js")
);
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");
const { UnsafeVaultPathError } = await import(modulePath("src/utils/vault-path.js"));

function settingsWith(contactsFolder = "Ressources/Contacts") {
  return { contactsFolder, modelesFolder: "Ressources/Modeles", archiveFolder: "Archives", chrono: {}, fontFamily: "Garamond", fontSize: "22", marginDxa: "1417" };
}

// --- ensureContactsFolder ---

test("ensureContactsFolder : crée le dossier s'il est absent", async () => {
  const { app } = createFakeVault([]);
  const settings = settingsWith();
  assert.equal(app.vault.getAbstractFileByPath(settings.contactsFolder), null);

  await ensureContactsFolder(app, settings);

  const folder = app.vault.getAbstractFileByPath(settings.contactsFolder);
  assert.ok(folder instanceof TFolder);
});

test("ensureContactsFolder : aucune erreur si le dossier existe déjà, et ne le recrée pas", async () => {
  const existing = new TFolder("Ressources/Contacts", []);
  const { app } = createFakeVault([existing]);
  const settings = settingsWith();

  await assert.doesNotReject(() => ensureContactsFolder(app, settings));
  assert.equal(app.vault.getAbstractFileByPath(settings.contactsFolder), existing);
});

// --- getContactsFromFolder ---

test("getContactsFromFolder : lit les contacts valides (fichiers .md avec frontmatter)", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact1 = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: M. Dupont\norganisme: Mairie\n---\n");
  const contact2 = new TFile("Ressources/Contacts/Martin.md", "---\nnom: Mme Martin\n---\n");
  const { app } = createFakeVault([folder, contact1, contact2]);
  const settings = settingsWith();

  const contacts = getContactsFromFolder(app, settings);

  assert.equal(contacts.length, 2);
  const noms = contacts.map((c) => c.nom).sort();
  assert.deepEqual(noms, ["M. Dupont", "Mme Martin"]);
});

test("getContactsFromFolder : chaque contact porte son _filePath", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: M. Dupont\n---\n");
  const { app } = createFakeVault([folder, contact]);
  const settings = settingsWith();

  const [found] = getContactsFromFolder(app, settings);
  assert.equal(found._filePath, "Ressources/Contacts/Dupont.md");
});

test("getContactsFromFolder : exclut les fichiers non Markdown", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: M. Dupont\n---\n");
  const image = new TFile("Ressources/Contacts/photo.png", "");
  const { app } = createFakeVault([folder, contact, image]);
  const settings = settingsWith();

  const contacts = getContactsFromFolder(app, settings);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].nom, "M. Dupont");
});

test("getContactsFromFolder : dossier absent renvoie une liste vide sans lever", async () => {
  const { app } = createFakeVault([]);
  const settings = settingsWith();
  assert.deepEqual(getContactsFromFolder(app, settings), []);
});

test("getContactsFromFolder : un fichier .md sans frontmatter est exclu", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const noFm = new TFile("Ressources/Contacts/Notes.md", "Juste du texte, pas de frontmatter.\n");
  const { app } = createFakeVault([folder, noFm]);
  const settings = settingsWith();

  assert.deepEqual(getContactsFromFolder(app, settings), []);
});

test("getContactsFromFolder : dossier dangereux ignoré", () => {
  const { app } = createFakeVault([]);
  assert.deepEqual(getContactsFromFolder(app, settingsWith("../Escape")), []);
});

test("ensureContactsFolder : dossier dangereux rejeté avant toute création", async () => {
  const { app } = createFakeVault([]);
  await assert.rejects(() => ensureContactsFolder(app, settingsWith("../Escape")), UnsafeVaultPathError);
  assert.equal(app.vault.getAbstractFileByPath("../Escape"), null);
});

test("saveContactToFile : dossier absolu rejeté avant toute écriture", async () => {
  const { app } = createFakeVault([]);
  await assert.rejects(() => saveContactToFile(app, settingsWith("/tmp/Contacts"), { nom: "Test" }), UnsafeVaultPathError);
  assert.equal(app.vault.getAbstractFileByPath("/tmp/Contacts/Test.md"), null);
});

test("contactsFolder : forme normalisable utilisée pour lecture et écriture", async () => {
  const { app } = createFakeVault([]);
  await ensureContactsFolder(app, settingsWith("Ressources//Contacts"));
  assert.ok(app.vault.getAbstractFileByPath("Ressources/Contacts") instanceof TFolder);
  assert.deepEqual(getContactsFromFolder(app, settingsWith("Ressources//Contacts")), []);
});

// --- saveContactToFile (création) ---

test("saveContactToFile : crée un fichier avec un nom de fichier sécurisé (caractères interdits remplacés)", async () => {
  const { app } = createFakeVault([]);
  const settings = settingsWith();

  const file = await saveContactToFile(app, settings, { nom: "Mairie / Service: Urbanisme" });

  assert.equal(file.path, "Ressources/Contacts/Mairie - Service- Urbanisme.md");
});

test("saveContactToFile : nom absent retombe sur 'Nouveau contact'", async () => {
  const { app } = createFakeVault([]);
  const settings = settingsWith();

  const file = await saveContactToFile(app, settings, {});

  assert.equal(file.path, "Ressources/Contacts/Nouveau contact.md");
});

test("saveContactToFile : gère les doublons de noms par suffixe numérique croissant", async () => {
  const { app } = createFakeVault([]);
  const settings = settingsWith();

  const first = await saveContactToFile(app, settings, { nom: "Dupont" });
  const second = await saveContactToFile(app, settings, { nom: "Dupont" });
  const third = await saveContactToFile(app, settings, { nom: "Dupont" });

  assert.equal(first.path, "Ressources/Contacts/Dupont.md");
  assert.equal(second.path, "Ressources/Contacts/Dupont-1.md");
  assert.equal(third.path, "Ressources/Contacts/Dupont-2.md");
});

test("saveContactToFile : crée le dossier des contacts au passage s'il est absent", async () => {
  const { app } = createFakeVault([]);
  const settings = settingsWith();

  await saveContactToFile(app, settings, { nom: "Dupont" });

  assert.ok(app.vault.getAbstractFileByPath(settings.contactsFolder) instanceof TFolder);
});

// --- updateContactFile (édition, sans perte du corps) ---

test("updateContactFile : ne perd jamais le corps Markdown existant du contact", async () => {
  const body = "Notes libres ajoutées à la main par l'utilisatrice.\n\nÀ recontacter en janvier.\n";
  const contact = new TFile("Ressources/Contacts/Dupont.md", `---\nnom: M. Dupont\n---\n\n${body}`);
  const { app } = createFakeVault([contact]);

  await updateContactFile(app, contact, { nom: "M. Dupont (mis à jour)" });

  assert.ok(contact.content.includes(body), "le corps existant doit rester présent tel quel");
});

test("updateContactFile : modifie les champs fournis sans toucher aux propriétés YAML inconnues", async () => {
  const contact = new TFile(
    "Ressources/Contacts/Dupont.md",
    "---\nnom: M. Dupont\norganisme: Mairie\nchamp_personnalise: gardé\n---\nCorps.\n"
  );
  const { app } = createFakeVault([contact]);

  await updateContactFile(app, contact, { nom: "M. Dupont", organisme: "Nouvelle mairie" });

  const cache = app.metadataCache.getFileCache(contact);
  assert.equal(cache.frontmatter.organisme, "Nouvelle mairie");
  assert.equal(cache.frontmatter.champ_personnalise, "gardé");
});

test("updateContactFile : n'écrit jamais _filePath comme propriété YAML", async () => {
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: M. Dupont\n---\nCorps.\n");
  const { app } = createFakeVault([contact]);

  await updateContactFile(app, contact, { nom: "M. Dupont", _filePath: "Ressources/Contacts/Dupont.md" });

  const cache = app.metadataCache.getFileCache(contact);
  assert.equal(Object.hasOwn(cache.frontmatter, "_filePath"), false);
});

// --- deleteContactFile (Lot 12) ---

test("deleteContactFile : supprime réellement le fichier du contact", async () => {
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: M. Dupont\n---\n");
  const { app } = createFakeVault([contact]);

  await deleteContactFile(app, contact);

  assert.equal(app.vault.getAbstractFileByPath("Ressources/Contacts/Dupont.md"), null);
});
