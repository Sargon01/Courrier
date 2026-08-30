import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { CourrierContactsView, activateCourrierContacts, VIEW_TYPE_COURRIER_CONTACTS } = await import(
  modulePath("src/views/courrier-contacts-view.js")
);
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");
const { createFakeEventBus } = await import("./helpers/fake-event-bus.js");
const { FakeElement, textsOf, buttonsOf, allElements } = await import("./helpers/fake-dom.js");

function contactFile(path, yaml) {
  return new TFile(path, `---\n${yaml}---\n`);
}

test("CourrierContactsView : affiche la navigation commune avec Contacts actif", async () => {
  const { view, contentEl, stateCalls } = createHarness();
  await view.onOpen();
  const navigation = allElements(contentEl).find((element) => element.classes.has("courrier-main-nav"));
  assert.ok(navigation);
  assert.ok(allElements(navigation).find((element) => element.text === "Contacts" && element.classes.has("is-active")));
  buttonsOf(navigation).find((element) => element.text === "Kanban").events.get("click")();
  await Promise.resolve();
  assert.deepEqual(stateCalls, [{ type: "courrier-kanban-view", active: true }]);
});

test("CourrierContactsView : conserve toute sa coque quand aucun contact n'est enregistré", async () => {
  const { view, contentEl } = createHarness({ files: [] });
  await view.onOpen();

  const navigation = allElements(contentEl).find((element) => element.classes.has("courrier-main-nav"));
  assert.ok(navigation);
  assert.equal(buttonsOf(navigation).length, 3);
  assert.ok(buttonsOf(navigation).find((element) => element.text === "Contacts" && element.classes.has("is-active")));
  assert.ok(buttonsOf(contentEl).find((element) => element.text === "Nouveau contact"));
  assert.ok(allElements(contentEl).find((element) => element.tag === "input" && element.attributes.placeholder === "Rechercher un contact…"));
  assert.ok(allElements(contentEl).find((element) => element.classes.has("courrier-contacts-empty") && element.text === "Aucun contact enregistré."));
});

function createHarness({ files = [], contactsFolder = "Ressources/Contacts" } = {}) {
  const { app: vaultApp, files: fileMap } = createFakeVault(files);
  const metadataBus = createFakeEventBus();
  const openedFiles = [];
  const stateCalls = [];
  const leaf = {
    async openFile(file) {
      openedFiles.push(file);
    },
    async setViewState(state) {
      stateCalls.push(state);
    },
  };
  const app = {
    ...vaultApp,
    workspace: { getLeaf: () => leaf, getActiveFile: () => null },
    metadataCache: {
      ...vaultApp.metadataCache,
      on: (event, cb) => metadataBus.on(event, cb),
    },
  };
  const host = { settings: { contactsFolder, modelesFolder: "Ressources/Modeles", archiveFolder: "Archives", chrono: {}, fontFamily: "a", fontSize: "1", marginDxa: "1" } };
  const contentEl = new FakeElement();
  const view = new CourrierContactsView({ app, contentEl, setViewState: leaf.setViewState }, host);
  return {
    view,
    app,
    contentEl,
    openedFiles,
    stateCalls,
    fireMetadataChanged: () => metadataBus.trigger("changed"),
    injectFileSilently: (file) => {
      fileMap.set(file.path, file);
    },
  };
}

function itemsOf(container) {
  return allElements(container).filter((el) => el.classes.has("courrier-contacts-item"));
}

// --- enregistrement / ouverture / doublon ---

test("CourrierContactsView : type de vue, titre et icône corrects", () => {
  const { view } = createHarness();
  assert.equal(view.getViewType(), VIEW_TYPE_COURRIER_CONTACTS);
  assert.equal(view.getDisplayText(), "Carnet d'adresses");
  assert.equal(view.getIcon(), "users");
});

test("activateCourrierContacts : crée une feuille (nouvel onglet) si aucune n'existe", async () => {
  const setViewStateCalls = [];
  const revealed = [];
  const newLeaf = { async setViewState(state) { setViewStateCalls.push(state); } };
  const app = {
    workspace: {
      getLeavesOfType: () => [],
      getLeaf: () => newLeaf,
      revealLeaf: async (leaf) => { revealed.push(leaf); },
    },
  };

  await activateCourrierContacts(app);

  assert.equal(setViewStateCalls[0].type, VIEW_TYPE_COURRIER_CONTACTS);
  assert.deepEqual(revealed, [newLeaf]);
});

test("activateCourrierContacts : aucun doublon — réutilise la feuille existante", async () => {
  const existingLeaf = {};
  let getLeafCalls = 0;
  const revealed = [];
  const app = {
    workspace: {
      getLeavesOfType: () => [existingLeaf],
      getLeaf: () => { getLeafCalls += 1; return {}; },
      revealLeaf: async (leaf) => { revealed.push(leaf); },
    },
  };

  await activateCourrierContacts(app);
  await activateCourrierContacts(app);

  assert.equal(getLeafCalls, 0);
  assert.deepEqual(revealed, [existingLeaf, existingLeaf]);
});

// --- création du dossier Contacts uniquement à l'usage réel ---

test("CourrierContactsView : ouverture de la vue crée le dossier Contacts s'il est absent", async () => {
  const { view, app } = createHarness({ files: [] });
  assert.equal(app.vault.getAbstractFileByPath("Ressources/Contacts"), null);

  await view.onOpen();

  assert.ok(app.vault.getAbstractFileByPath("Ressources/Contacts") instanceof TFolder);
});

test("CourrierContactsView : une erreur d'initialisation conserve la coque et la navigation", async () => {
  const { view, app, contentEl, stateCalls } = createHarness({ files: [] });
  app.vault.createFolder = async () => { throw new Error("échec simulé"); };
  const notices = [];
  const previous = Notice.onCreate;
  Notice.onCreate = (message) => notices.push(message);

  try {
    await view.onOpen();
  } finally {
    Notice.onCreate = previous;
  }

  assert.ok(allElements(contentEl).find((element) => element.classes.has("courrier-main-nav")));
  assert.deepEqual(buttonsOf(contentEl).slice(0, 3).map((button) => button.text), ["Registre", "Kanban", "Contacts"]);
  assert.ok(buttonsOf(contentEl).find((button) => button.text === "Nouveau contact"));
  assert.ok(textsOf(contentEl).includes("Aucun contact enregistré."));
  assert.deepEqual(notices, ["Impossible d'initialiser le carnet d'adresses : échec simulé"]);

  buttonsOf(contentEl).find((button) => button.text === "Registre").events.get("click")();
  await Promise.resolve();
  assert.deepEqual(stateCalls, [{ type: "courrier-registre-view", active: true }]);
});

test("Le chargement du plugin ne crée jamais le dossier Contacts", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src" : "../src";
  const source = await readFile(new URL(`${base}/main.ts`, import.meta.url), "utf8");
  assert.ok(!/ensureContactsFolder/.test(source), "main.ts ne doit jamais appeler ensureContactsFolder");
});

// --- détection / exclusion ---

test("CourrierContactsView : détecte les contacts valides, exclut les fichiers non Markdown", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Dupont.md", "nom: Dupont\nville: Lyon\n");
  const image = new TFile("Ressources/Contacts/photo.png", "");
  const { view, contentEl } = createHarness({ files: [folder, contact, image] });

  await view.onOpen();

  assert.equal(itemsOf(contentEl).length, 1);
  assert.ok(textsOf(contentEl).includes("Dupont"));
});

test("CourrierContactsView : exclut les fichiers .md ordinaires sans frontmatter", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const note = new TFile("Ressources/Contacts/Notes.md", "Juste du texte.");
  const { view, contentEl } = createHarness({ files: [folder, note] });

  await view.onOpen();

  assert.equal(itemsOf(contentEl).length, 0);
});

// --- état vide ---

test("CourrierContactsView : état vide clair sans aucun contact", async () => {
  const { view, contentEl } = createHarness({ files: [] });
  await view.onOpen();
  assert.ok(textsOf(contentEl).some((t) => /[Aa]ucun contact enregistré/.test(t)));
});

// --- recherche ---

test("CourrierContactsView : recherche filtre sur n'importe quelle valeur de la fiche", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const a = contactFile("Ressources/Contacts/A.md", "nom: Dupont\nville: Lyon\n");
  const b = contactFile("Ressources/Contacts/B.md", "nom: Martin\nville: Paris\n");
  const { view, contentEl } = createHarness({ files: [folder, a, b] });
  await view.onOpen();
  assert.equal(itemsOf(contentEl).length, 2);

  view.filterText = "lyon";
  view.renderList();

  assert.equal(itemsOf(contentEl).length, 1);
  assert.ok(textsOf(contentEl).includes("Dupont"));
});

test("CourrierContactsView : message dédié quand la recherche ne donne aucun résultat", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const a = contactFile("Ressources/Contacts/A.md", "nom: Dupont\n");
  const { view, contentEl } = createHarness({ files: [folder, a] });
  await view.onOpen();

  view.filterText = "introuvable";
  view.renderList();

  assert.ok(textsOf(contentEl).some((t) => /ne correspond à la recherche/.test(t)));
});

// --- contact incomplet ---

test("CourrierContactsView : contact incomplet affiché sans planter, marqué visuellement", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const incomplete = contactFile("Ressources/Contacts/Incomplet.md", "nom: Dupont\n");
  const { view, contentEl } = createHarness({ files: [folder, incomplete] });

  await assert.doesNotReject(() => view.onOpen());

  const [item] = itemsOf(contentEl);
  assert.ok(item.classes.has("courrier-contacts-item-incomplete"));
});

test("CourrierContactsView : contact complet n'est pas marqué incomplet", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const complete = contactFile("Ressources/Contacts/Complet.md", "nom: Dupont\nadresse: 1 rue de la Mairie\ncode_postal: 69000\nville: Lyon\n");
  const { view, contentEl } = createHarness({ files: [folder, complete] });

  await view.onOpen();

  const [item] = itemsOf(contentEl);
  assert.ok(!item.classes.has("courrier-contacts-item-incomplete"));
});

// --- création ---

test("CourrierContactsView : createContact affiche immédiatement le contact créé", async () => {
  const { view, contentEl } = createHarness({ files: [] });
  await view.onOpen();
  assert.equal(itemsOf(contentEl).length, 0);

  await view.createContact({ nom: "Nouveau", ville: "Nice" });

  assert.equal(itemsOf(contentEl).length, 1);
  assert.ok(textsOf(contentEl).includes("Nouveau"));
});

test("CourrierContactsView : affiche la création même si le metadataCache est temporairement vide", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const { view, app, contentEl } = createHarness({ files: [folder] });
  await view.onOpen();

  const cachedGetFileCache = app.metadataCache.getFileCache;
  app.metadataCache.getFileCache = () => null;

  await view.createContact({ nom: "Dupont", ville: "Paris" });

  const file = app.vault.getAbstractFileByPath("Ressources/Contacts/Dupont.md");
  assert.ok(file instanceof TFile);
  assert.match(file.content, /nom: Dupont/);
  assert.ok(textsOf(contentEl).includes("Dupont"));

  app.metadataCache.getFileCache = cachedGetFileCache;
  await view.refresh();
  assert.equal(itemsOf(contentEl).length, 1);
  assert.ok(textsOf(contentEl).includes("Dupont"));
});

test("CourrierContactsView : rend l'erreur de sauvegarde visible et la propage", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const { view, app, contentEl } = createHarness({ files: [folder] });
  await view.onOpen();
  app.vault.create = async () => { throw new Error("Erreur écriture test"); };

  const notices = [];
  const previous = Notice.onCreate;
  Notice.onCreate = (message) => notices.push(message);
  try {
    await assert.rejects(() => view.createContact({ nom: "Échec" }), /Erreur écriture test/);
  } finally {
    Notice.onCreate = previous;
  }

  assert.deepEqual(notices, ["Impossible de créer le contact : Erreur écriture test"]);
  assert.equal(itemsOf(contentEl).length, 0);
});

test("CourrierContactsView : conserve les contacts existants et distingue les doublons par chemin", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const existing = contactFile("Ressources/Contacts/Dupont.md", "nom: Dupont\n");
  const { view, app, contentEl } = createHarness({ files: [folder, existing] });
  await view.onOpen();

  await view.createContact({ nom: "Martin", ville: "Lyon" });
  await view.createContact({ nom: "Dupont", ville: "Marseille" });

  const files = [
    app.vault.getAbstractFileByPath("Ressources/Contacts/Dupont.md"),
    app.vault.getAbstractFileByPath("Ressources/Contacts/Dupont-1.md"),
  ];
  assert.ok(files.every((file) => file instanceof TFile));
  assert.equal(itemsOf(contentEl).length, 3);
  assert.ok(textsOf(contentEl).includes("Martin"));
});

test("CourrierContactsView : bouton 'Nouveau contact' présent et cliquable sans lever", async () => {
  const { view, contentEl } = createHarness({ files: [] });
  await view.onOpen();

  const btn = buttonsOf(contentEl).find((b) => b.text === "Nouveau contact");
  assert.ok(btn);
  assert.doesNotThrow(() => btn.events.get("click")({ stopPropagation() {} }));
});

// --- modification ---

test("CourrierContactsView : editContact modifie le contact et rafraîchit la liste", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Dupont.md", "nom: Dupont\nville: Lyon\n");
  const { view, contentEl, app } = createHarness({ files: [folder, contact] });
  await view.onOpen();

  await view.editContact(contact, { nom: "Dupont", ville: "Marseille" });

  assert.ok(textsOf(contentEl).includes("Marseille"));
  assert.match(app.vault.getAbstractFileByPath("Ressources/Contacts/Dupont.md").content, /ville: Marseille/);
});

test("CourrierContactsView : préserve le corps existant lors d'une modification", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const body = "Notes libres écrites à la main.\n";
  const contact = new TFile("Ressources/Contacts/Dupont.md", `---\nnom: Dupont\n---\n\n${body}`);
  const { view } = createHarness({ files: [folder, contact] });
  await view.onOpen();

  await view.editContact(contact, { nom: "Dupont mis à jour" });

  assert.ok(contact.content.includes(body));
});

test("Bouton 'Modifier' présent pour chaque contact", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Dupont.md", "nom: Dupont\n");
  const { view, contentEl } = createHarness({ files: [folder, contact] });
  await view.onOpen();

  const [item] = itemsOf(contentEl);
  const editBtn = buttonsOf(item).find((b) => b.text === "Modifier");
  assert.ok(editBtn);
  assert.doesNotThrow(() => editBtn.events.get("click")({ stopPropagation() {} }));
});

// --- suppression avec confirmation ---

test("CourrierContactsView : removeContact supprime réellement le contact et rafraîchit la liste", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Dupont.md", "nom: Dupont\n");
  const { view, contentEl, app } = createHarness({ files: [folder, contact] });
  await view.onOpen();
  assert.equal(itemsOf(contentEl).length, 1);

  await view.removeContact(contact);

  assert.equal(itemsOf(contentEl).length, 0);
  assert.equal(app.vault.getAbstractFileByPath("Ressources/Contacts/Dupont.md"), null);
});

test("CourrierContactsView : bouton 'Supprimer' présent, ouvre une confirmation sans lever (aucune suppression tant que non confirmée)", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Dupont.md", "nom: Dupont\n");
  const { view, contentEl, app } = createHarness({ files: [folder, contact] });
  await view.onOpen();

  const [item] = itemsOf(contentEl);
  const deleteBtn = buttonsOf(item).find((b) => b.text === "Supprimer");
  assert.ok(deleteBtn);
  assert.doesNotThrow(() => deleteBtn.events.get("click")({ stopPropagation() {} }));

  // Le bouton ouvre seulement une modale de confirmation (voir
  // `confirm-modal.test.js` pour le comportement de cette modale
  // elle-même) — le fichier ne doit pas encore être supprimé.
  assert.ok(app.vault.getAbstractFileByPath("Ressources/Contacts/Dupont.md"));
});

// --- rafraîchissement automatique ---

test("CourrierContactsView : actualisation automatique après création", async () => {
  const { view, contentEl } = createHarness({ files: [] });
  await view.onOpen();

  await view.app.vault.createFolder("Ressources/Contacts");
  await view.app.vault.create("Ressources/Contacts/Créé.md", "---\nnom: Créé\n---\n");

  assert.ok(textsOf(contentEl).includes("Créé"));
});

test("CourrierContactsView : actualisation automatique après modification (metadataCache 'changed')", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Dupont.md", "nom: Avant\n");
  const { view, contentEl, app, fireMetadataChanged } = createHarness({ files: [folder, contact] });
  await view.onOpen();
  assert.ok(textsOf(contentEl).includes("Avant"));

  await app.vault.modify(contact, "---\nnom: Après\n---\n");
  await fireMetadataChanged();

  assert.ok(textsOf(contentEl).includes("Après"));
});

test("CourrierContactsView : actualisation automatique après suppression", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Dupont.md", "nom: Dupont\n");
  const { view, contentEl, app } = createHarness({ files: [folder, contact] });
  await view.onOpen();
  assert.equal(itemsOf(contentEl).length, 1);

  await app.vault.delete(contact);

  assert.equal(itemsOf(contentEl).length, 0);
});

// --- ouverture ---

test("CourrierContactsView : bouton 'Ouvrir' ouvre le fichier du contact", async () => {
  const folder = new TFolder("Ressources/Contacts", []);
  const contact = contactFile("Ressources/Contacts/Dupont.md", "nom: Dupont\n");
  const { view, contentEl, openedFiles } = createHarness({ files: [folder, contact] });
  await view.onOpen();

  const [item] = itemsOf(contentEl);
  const openBtn = buttonsOf(item).find((b) => b.text === "Ouvrir");
  await openBtn.events.get("click")({ stopPropagation() {} });

  assert.equal(openedFiles.length, 1);
  assert.equal(openedFiles[0].path, "Ressources/Contacts/Dupont.md");
});

// --- absence de fuite d'événements ---

test("CourrierContactsView : les écouteurs vault/metadataCache sont retirés après fermeture (unload)", async () => {
  const { view, app } = createHarness({ files: [] });
  await view.onOpen();
  assert.equal(view._registeredEvents.length, 4, "create, rename, delete, changed");

  view.unload();

  assert.equal(view._registeredEvents.length, 0);
  await assert.doesNotReject(() => app.vault.create("Post-fermeture.md", "---\nnom: Test\n---\n"));
});

// --- non-régression : kanban (Lot 11), suivi (Lot 10), registre (Lot 9), création (Lot 8), panneau (Lot 7), export/impression (Lots 5-6) ---

test("Non-régression : kanban des courriers (Lot 11) toujours fonctionnel", async () => {
  const { CourrierKanbanView } = await import(modulePath("src/views/courrier-kanban-view.js"));
  const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
  const { app: vaultApp } = createFakeVault([file]);
  const app = { ...vaultApp, workspace: { getLeaf: () => ({ async openFile() {} }), getActiveFile: () => null }, metadataCache: { ...vaultApp.metadataCache, on: () => ({ unsubscribe() {} }) } };
  const contentEl = new FakeElement();
  const host = { settings: { chrono: {}, modelesFolder: "X", contactsFolder: "Y", archiveFolder: "Z", fontFamily: "a", fontSize: "1", marginDxa: "1" } };
  const kanban = new CourrierKanbanView({ app, contentEl }, host);
  await kanban.onOpen();
  assert.ok(textsOf(contentEl).includes("Test"));
});

test("Non-régression : suivi statut/relance (Lot 10) toujours fonctionnel", async () => {
  const { updateStatut } = await import(modulePath("src/services/courrier-suivi.js"));
  const { Notice } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
  const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
  const { app } = createFakeVault([file]);

  const previous = Notice.onCreate;
  Notice.onCreate = () => {};
  const result = await updateStatut(app, file, "Envoyé");
  Notice.onCreate = previous;

  assert.equal(result.success, true);
});

test("Non-régression : registre des courriers (Lot 9) toujours fonctionnel", async () => {
  const { CourrierRegistreView } = await import(modulePath("src/views/courrier-registre-view.js"));
  const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
  const { app: vaultApp } = createFakeVault([file]);
  const app = { ...vaultApp, workspace: { getLeaf: () => ({ async openFile() {} }), getActiveFile: () => null }, metadataCache: { ...vaultApp.metadataCache, on: () => ({ unsubscribe() {} }) } };
  const contentEl = new FakeElement();
  const host = { settings: { chrono: {}, modelesFolder: "X", contactsFolder: "Y", archiveFolder: "Z", fontFamily: "a", fontSize: "1", marginDxa: "1" }, async saveSettings() {} };
  const registre = new CourrierRegistreView({ app, contentEl }, host);
  await registre.onOpen();
  assert.ok(textsOf(contentEl).includes("Test"));
});

test("Non-régression : création de courrier (Lot 8) toujours fonctionnelle", async () => {
  const { createNewCourrier } = await import(modulePath("src/services/courrier-files.js"));
  const { app } = createFakeVault([]);
  const result = await createNewCourrier(app, { settings: { chrono: {} }, async saveSettings() {} }, {
    templateKey: "administratif", title: "Test création", expediteur: "", destinataire: "", objet: "", date: "", ref: "", folderPath: "", templatePath: "",
  });
  assert.equal(result.success, true);
});

test("Non-régression : panneau Courrier (Lot 7) toujours fonctionnel", async () => {
  const { CourrierPanelView } = await import(modulePath("src/views/courrier-panel-view.js"));
  const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
  const { app } = createFakeVault([file]);
  const workspaceBus = createFakeEventBus();
  const metadataBus = createFakeEventBus();
  const panelApp = {
    ...app,
    workspace: { getActiveFile: () => file, on: (e, cb) => workspaceBus.on(e, cb), getLeaf: () => ({ async openFile() {} }) },
    metadataCache: { ...app.metadataCache, on: (e, cb) => metadataBus.on(e, cb) },
  };
  const contentEl = new FakeElement();
  const panel = new CourrierPanelView({ app: panelApp, contentEl }, { settings: { chrono: {} }, async saveSettings() {} });
  await panel.onOpen();
  assert.ok(textsOf(contentEl).includes("Test"));
});

test("Non-régression : export DOCX et impression (Lots 5-6) toujours fonctionnels", async () => {
  const { exportCourrierDocx } = await import(modulePath("src/export/docx-export.js"));
  const { checkPrintAvailability } = await import(modulePath("src/export/print-view.js"));
  const { DEFAULT_SETTINGS } = await import(modulePath("src/types.js"));

  const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, DEFAULT_SETTINGS, file);
  assert.equal(result.success, true);
  assert.equal(typeof checkPrintAvailability().available, "boolean");
});

// --- absence d'API Electron/Node/privées ---

test("courrier-contacts-view.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/views" : "../src/views";
  const source = await readFile(new URL(`${base}/courrier-contacts-view.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
  assert.ok(!/child_process/.test(source));
  assert.ok(!/vault\.adapter\.\w+\(/.test(source));
  assert.ok(!/\.innerHTML\s*=/.test(source));
});
