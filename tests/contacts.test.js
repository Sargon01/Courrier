import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { ensureContactsFolder, resolveContactsFolderPath, getContactsFromFolder, saveContactToFile, updateContactFile, deleteContactFile } = await import(
  modulePath("src/services/contacts.js")
);
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");
const { UnsafeVaultPathError } = await import(modulePath("src/utils/vault-path.js"));

function settingsWith(contactsFolder = "Ressources/Contacts") {
  return { contactsFolder, modelesFolder: "Ressources/Modeles", archiveFolder: "Archives", chrono: {}, fontFamily: "Garamond", fontSize: "22", marginDxa: "1417" };
}

// --- ensureContactsFolder ---

test("resolveContactsFolderPath : une configuration vide utilise le dossier par défaut", () => {
  assert.equal(resolveContactsFolderPath(settingsWith("")), "Ressources/Contacts");
  assert.equal(resolveContactsFolderPath(settingsWith("   ")), "Ressources/Contacts");
  assert.equal(resolveContactsFolderPath(settingsWith("\t")), "Ressources/Contacts");
});

test("resolveContactsFolderPath : conserve une configuration personnalisée normalisable", () => {
  assert.equal(resolveContactsFolderPath(settingsWith("Administration//Carnet")), "Administration/Carnet");
});

test("ensureContactsFolder : crée les dossiers parents et le dossier final s'ils sont absents", async () => {
  const { app } = createFakeVault([]);
  const settings = settingsWith();
  assert.equal(app.vault.getAbstractFileByPath(settings.contactsFolder), null);

  await ensureContactsFolder(app, settings);

  assert.ok(app.vault.getAbstractFileByPath("Ressources") instanceof TFolder);
  const folder = app.vault.getAbstractFileByPath(settings.contactsFolder);
  assert.ok(folder instanceof TFolder);
});

test("ensureContactsFolder : une configuration vide crée le dossier par défaut", async () => {
  const { app } = createFakeVault([]);
  await ensureContactsFolder(app, settingsWith(""));
  assert.ok(app.vault.getAbstractFileByPath("Ressources") instanceof TFolder);
  assert.ok(app.vault.getAbstractFileByPath("Ressources/Contacts") instanceof TFolder);
});

test("ensureContactsFolder : crée les composants manquants dans l'ordre", async () => {
  const { app } = createFakeVault([]);
  const createdPaths = [];
  const createFolder = app.vault.createFolder;
  app.vault.createFolder = async (path) => {
    createdPaths.push(path);
    return createFolder(path);
  };

  await ensureContactsFolder(app, settingsWith("Administration/Courrier/Contacts"));

  assert.deepEqual(createdPaths, ["Administration", "Administration/Courrier", "Administration/Courrier/Contacts"]);
});

test("ensureContactsFolder : complète un parent existant sans le recréer", async () => {
  const parent = new TFolder("Ressources", []);
  const { app } = createFakeVault([parent]);
  const createdPaths = [];
  const createFolder = app.vault.createFolder;
  app.vault.createFolder = async (path) => {
    createdPaths.push(path);
    return createFolder(path);
  };

  await ensureContactsFolder(app, settingsWith());

  assert.deepEqual(createdPaths, ["Ressources/Contacts"]);
  assert.ok(app.vault.getAbstractFileByPath("Ressources/Contacts") instanceof TFolder);
});

test("ensureContactsFolder : aucune erreur si le dossier existe déjà, et ne le recrée pas", async () => {
  const existing = new TFolder("Ressources/Contacts", []);
  const { app } = createFakeVault([existing]);
  const settings = settingsWith();

  await assert.doesNotReject(() => ensureContactsFolder(app, settings));
  assert.equal(app.vault.getAbstractFileByPath(settings.contactsFolder), existing);
});

test("ensureContactsFolder : deux appels successifs sont idempotents", async () => {
  const { app } = createFakeVault([]);
  const createdPaths = [];
  const createFolder = app.vault.createFolder;
  app.vault.createFolder = async (path) => {
    createdPaths.push(path);
    return createFolder(path);
  };

  await ensureContactsFolder(app, settingsWith());
  await ensureContactsFolder(app, settingsWith());

  assert.deepEqual(createdPaths, ["Ressources", "Ressources/Contacts"]);
});

test("ensureContactsFolder : tolère une création concurrente du parent", async () => {
  const { app } = createFakeVault([]);
  const createFolder = app.vault.createFolder;
  let parentChecks = 0;
  const getAbstractFileByPath = app.vault.getAbstractFileByPath;
  app.vault.getAbstractFileByPath = (path) => {
    if (path === "Ressources") {
      parentChecks++;
      if (parentChecks === 1) return null;
    }
    return getAbstractFileByPath(path);
  };
  app.vault.createFolder = async (path) => {
    if (path === "Ressources") {
      await createFolder(path);
      throw new Error("Folder already exists.");
    }
    return createFolder(path);
  };

  await assert.doesNotReject(() => ensureContactsFolder(app, settingsWith()));
  assert.ok(app.vault.getAbstractFileByPath("Ressources/Contacts") instanceof TFolder);
});

test("ensureContactsFolder : tolère une création concurrente du dossier final", async () => {
  const parent = new TFolder("Ressources", []);
  const { app } = createFakeVault([parent]);
  const createFolder = app.vault.createFolder;
  let finalChecks = 0;
  const getAbstractFileByPath = app.vault.getAbstractFileByPath;
  app.vault.getAbstractFileByPath = (path) => {
    if (path === "Ressources/Contacts") {
      finalChecks++;
      if (finalChecks === 1) return null;
    }
    return getAbstractFileByPath(path);
  };
  app.vault.createFolder = async (path) => {
    await createFolder(path);
    if (path === "Ressources/Contacts") throw new Error("Folder already exists.");
    return app.vault.getAbstractFileByPath(path);
  };

  await assert.doesNotReject(() => ensureContactsFolder(app, settingsWith()));
  assert.ok(app.vault.getAbstractFileByPath("Ressources/Contacts") instanceof TFolder);
});

test("ensureContactsFolder : tolère Folder already exists même sans relecture immédiate", async () => {
  const { app } = createFakeVault([]);
  app.vault.createFolder = async () => { throw new Error("Folder already exists."); };

  await assert.doesNotReject(() => ensureContactsFolder(app, settingsWith("Contacts")));
});

test("ensureContactsFolder : propage les erreurs de création inconnues", async () => {
  const { app } = createFakeVault([]);
  app.vault.createFolder = async () => { throw new Error("Permission denied"); };

  await assert.rejects(() => ensureContactsFolder(app, settingsWith("Contacts")), /Permission denied/);
});

test("ensureContactsFolder : rejette une collision avec un fichier parent", async () => {
  const file = new TFile("Ressources", "");
  const { app } = createFakeVault([file]);

  await assert.rejects(
    () => ensureContactsFolder(app, settingsWith()),
    /Impossible de créer le dossier Contacts : "Ressources" existe déjà et n'est pas un dossier\./
  );
  assert.equal(app.vault.getAbstractFileByPath("Ressources"), file);
});

test("ensureContactsFolder : rejette une collision avec un fichier du chemin final", async () => {
  const parent = new TFolder("Ressources", []);
  const file = new TFile("Ressources/Contacts", "");
  const { app } = createFakeVault([parent, file]);

  await assert.rejects(
    () => ensureContactsFolder(app, settingsWith()),
    /Impossible de créer le dossier Contacts : "Ressources\/Contacts" existe déjà et n'est pas un dossier\./
  );
  assert.equal(app.vault.getAbstractFileByPath("Ressources/Contacts"), file);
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

test("getContactsFromFolder : une configuration vide lit le dossier par défaut", () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: Dupont\n---\n");
  const { app } = createFakeVault([folder, contact]);
  assert.equal(getContactsFromFolder(app, settingsWith(""))[0].nom, "Dupont");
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

test("contactsFolder : une valeur personnalisée est utilisée par ensure, save et lecture", async () => {
  const { app } = createFakeVault([]);
  const settings = settingsWith("Administration/Carnet");

  await ensureContactsFolder(app, settings);
  const file = await saveContactToFile(app, settings, { nom: "Dupont" });

  assert.equal(file.path, "Administration/Carnet/Dupont.md");
  assert.equal(getContactsFromFolder(app, settings)[0].nom, "Dupont");
  assert.equal(app.vault.getAbstractFileByPath("Ressources/Contacts"), null);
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

test("saveContactToFile : une configuration vide utilise le dossier par défaut", async () => {
  const { app } = createFakeVault([]);
  const file = await saveContactToFile(app, settingsWith(""), { nom: "Dupont" });
  assert.equal(file.path, "Ressources/Contacts/Dupont.md");
});

test("saveContactToFile : délègue la préparation du dossier à ensureContactsFolder", async () => {
  const { app } = createFakeVault([]);
  app.vault.createFolder = async () => { throw new Error("Folder already exists."); };

  const file = await saveContactToFile(app, settingsWith(), { nom: "Dupont" });

  assert.equal(file.path, "Ressources/Contacts/Dupont.md");
  assert.ok(file instanceof TFile);
});

test("saveContactToFile : ne contient plus de création directe de dossier", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src" : "../src";
  const source = await readFile(new URL(`${base}/services/contacts.ts`, import.meta.url), "utf8");
  const saveBody = source.slice(source.indexOf("export async function saveContactToFile"), source.indexOf("/** Modifie un contact"));
  assert.ok(!/createFolder\s*\(/.test(saveBody));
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
