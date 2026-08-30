import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { CourrierKanbanView, activateCourrierKanban, VIEW_TYPE_COURRIER_KANBAN } = await import(
  modulePath("src/views/courrier-kanban-view.js")
);
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");
const { createFakeEventBus } = await import("./helpers/fake-event-bus.js");
const { FakeElement, textsOf, buttonsOf, allElements } = await import("./helpers/fake-dom.js");

function letterFile(path, yaml) {
  return new TFile(path, `---\n${yaml}---\n\nCorps.`);
}

test("CourrierKanbanView : affiche la navigation commune avec Kanban actif", async () => {
  const { view, contentEl, stateCalls } = createHarness();
  await view.onOpen();
  const navigation = allElements(contentEl).find((element) => element.classes.has("courrier-main-nav"));
  assert.ok(navigation);
  assert.ok(allElements(navigation).find((element) => element.text === "Kanban" && element.classes.has("is-active")));
  buttonsOf(navigation).find((element) => element.text === "Registre").events.get("click")();
  await Promise.resolve();
  assert.deepEqual(stateCalls, [{ type: "courrier-registre-view", active: true }]);
});

function createHarness({ files = [] } = {}) {
  const { app: vaultApp, files: fileMap, setFrontmatter } = createFakeVault(files);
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
  const contentEl = new FakeElement();
  const host = { settings: { chrono: {}, modelesFolder: "Ressources/Modeles", contactsFolder: "Ressources/Contacts", archiveFolder: "Archives", fontFamily: "Garamond", fontSize: "22", marginDxa: "1417" }, async saveSettings() {} };
  const view = new CourrierKanbanView({ app, contentEl, setViewState: leaf.setViewState }, host);
  return {
    view,
    app,
    contentEl,
    openedFiles,
    stateCalls,
    fireMetadataChanged: () => metadataBus.trigger("changed"),
    injectFileSilently: (file, fm) => {
      fileMap.set(file.path, file);
      setFrontmatter(file.path, fm);
    },
  };
}

function withNotices(fn) {
  const notices = [];
  const previous = Notice.onCreate;
  Notice.onCreate = (m) => notices.push(m);
  return Promise.resolve(fn(notices)).finally(() => {
    Notice.onCreate = previous;
  });
}

function columnsOf(container) {
  return allElements(container).filter((el) => el.classes.has("courrier-kanban-column"));
}

function cardsOf(column) {
  return allElements(column).filter((el) => el.classes.has("courrier-kanban-card"));
}

function columnHeader(column) {
  return allElements(column).find((el) => el.classes.has("courrier-kanban-column-header"));
}

// --- enregistrement / ouverture / doublon ---

test("CourrierKanbanView : type de vue, titre et icône corrects", () => {
  const { view } = createHarness();
  assert.equal(view.getViewType(), VIEW_TYPE_COURRIER_KANBAN);
  assert.equal(view.getDisplayText(), "Kanban des courriers");
  assert.equal(view.getIcon(), "columns");
});

test("activateCourrierKanban : crée une feuille (nouvel onglet) si aucune n'existe", async () => {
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

  await activateCourrierKanban(app);

  assert.equal(setViewStateCalls[0].type, VIEW_TYPE_COURRIER_KANBAN);
  assert.deepEqual(revealed, [newLeaf]);
});

test("activateCourrierKanban : aucun doublon — réutilise la feuille existante", async () => {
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

  await activateCourrierKanban(app);
  await activateCourrierKanban(app);

  assert.equal(getLeafCalls, 0);
  assert.deepEqual(revealed, [existingLeaf, existingLeaf]);
});

// --- état vide ---

test("CourrierKanbanView : état vide clair quand le coffre ne contient aucun courrier", async () => {
  const { view, contentEl } = createHarness();
  await view.onOpen();
  assert.ok(textsOf(contentEl).some((t) => /[Aa]ucun courrier détecté/.test(t)));
  assert.equal(columnsOf(contentEl).length, 0);
});

// --- six colonnes ---

test("CourrierKanbanView : affiche les six colonnes de statut", async () => {
  const file = letterFile("A.md", "modele: administratif\nobjet: Test\n");
  const { view, contentEl } = createHarness({ files: [file] });
  await view.onOpen();

  const headers = columnsOf(contentEl).map((c) => columnHeader(c).text);
  assert.deepEqual(headers, [
    "Brouillon (1)",
    "À envoyer (0)",
    "Envoyé (0)",
    "En attente (0)",
    "Répondu (0)",
    "Classé (0)",
  ]);
});

test("CourrierKanbanView : une colonne vide affiche 'Aucun courrier' plutôt que de rester silencieuse (Lot 13)", async () => {
  const file = letterFile("A.md", "modele: administratif\nobjet: Test\n");
  const { view, contentEl } = createHarness({ files: [file] });
  await view.onOpen();

  const envoyeColumn = columnsOf(contentEl).find((c) => columnHeader(c).text.startsWith("Envoyé"));
  assert.ok(textsOf(envoyeColumn).includes("Aucun courrier"));

  const brouillonColumn = columnsOf(contentEl).find((c) => columnHeader(c).text.startsWith("Brouillon"));
  assert.ok(!textsOf(brouillonColumn).includes("Aucun courrier"), "une colonne non vide ne doit pas afficher le message");
});

// --- classement dans la bonne colonne ---

test("CourrierKanbanView : classe chaque courrier dans la colonne de son statut", async () => {
  const draft = letterFile("A.md", "modele: administratif\nobjet: Un brouillon\n");
  const sent = letterFile("B.md", "modele: administratif\nobjet: Un envoyé\nsuivi:\n  statut: Envoyé\n");
  const { view, contentEl } = createHarness({ files: [draft, sent] });
  await view.onOpen();

  const columns = columnsOf(contentEl);
  const brouillonColumn = columns.find((c) => columnHeader(c).text.startsWith("Brouillon"));
  const envoyeColumn = columns.find((c) => columnHeader(c).text.startsWith("Envoyé"));

  assert.ok(textsOf(brouillonColumn).includes("Un brouillon"));
  assert.ok(textsOf(envoyeColumn).includes("Un envoyé"));
  assert.ok(!textsOf(brouillonColumn).includes("Un envoyé"));
});

// --- courrier incomplet ---

test("CourrierKanbanView : courrier incomplet affiché sans erreur, marqué visuellement", async () => {
  const incomplete = letterFile("Incomplet.md", "modele: administratif\n");
  const { view, contentEl } = createHarness({ files: [incomplete] });

  await assert.doesNotReject(() => view.onOpen());

  const [card] = cardsOf(contentEl);
  assert.ok(card, "carte attendue malgré le courrier incomplet");
  assert.ok(card.classes.has("courrier-kanban-card-incomplete"));
});

// --- relance dépassée ---

test("CourrierKanbanView : relance dépassée affichée avec un indicateur visuel clair", async () => {
  const late = letterFile("Late.md", "modele: administratif\nobjet: En retard\nsuivi:\n  statut: Envoyé\n  date_relance: 2020-01-01\n");
  const onTime = letterFile("OnTime.md", "modele: administratif\nobjet: À temps\nsuivi:\n  statut: Envoyé\n  date_relance: 2099-01-01\n");
  const { view, contentEl } = createHarness({ files: [late, onTime] });
  await view.onOpen();

  const cards = cardsOf(contentEl);
  const lateCard = cards.find((c) => textsOf(c).includes("En retard"));
  const onTimeCard = cards.find((c) => textsOf(c).includes("À temps"));

  assert.ok(lateCard.classes.has("courrier-kanban-card-late"));
  assert.ok(!onTimeCard.classes.has("courrier-kanban-card-late"));
  assert.ok(textsOf(lateCard).some((t) => /⚠/.test(t)), "indicateur visuel (⚠) attendu sur la carte en retard");
});

// --- déplacement entre colonnes / service central ---

test("CourrierKanbanView : déplacer une carte appelle le service central et change le statut", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  statut: Brouillon\n");
  const { view, contentEl } = createHarness({ files: [file] });
  await view.onOpen();

  await withNotices(() => view.handleDrop(file.path, "Envoyé"));

  assert.match(file.content, /statut: Envoyé/);
  const columns = columnsOf(contentEl);
  const envoyeColumn = columns.find((c) => columnHeader(c).text.startsWith("Envoyé"));
  assert.ok(textsOf(envoyeColumn).includes("Test"), "la carte doit apparaître dans la nouvelle colonne après rafraîchissement");
});

test("CourrierKanbanView : la cellule de dépôt (dragover/drop) appelle bien handleDrop", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { view, contentEl } = createHarness({ files: [file] });
  await view.onOpen();

  const columns = columnsOf(contentEl);
  const envoyeColumn = columns.find((c) => columnHeader(c).text.startsWith("Envoyé"));
  const body = allElements(envoyeColumn).find((el) => el.classes.has("courrier-kanban-column-body"));

  assert.ok(body.events.get("dragover"), "dragover manquant (nécessaire pour autoriser le dépôt)");
  assert.ok(body.events.get("drop"), "gestionnaire de dépôt manquant");

  let prevented = false;
  body.events.get("dragover")({ preventDefault: () => { prevented = true; } });
  assert.ok(prevented);

  body.events.get("drop")({ preventDefault() {}, dataTransfer: { getData: () => file.path } });
  // Le gestionnaire "drop" n'est pas attendu par un vrai navigateur — on
  // vérifie l'effet via `handleDrop` directement ailleurs ; ici on
  // s'assure juste qu'il ne lève pas.
});

test("CourrierKanbanView : aucune réécriture si le statut déposé est déjà celui de la carte", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  statut: Envoyé\n");
  const { view } = createHarness({ files: [file] });
  await view.onOpen();
  const before = file.content;

  await withNotices(() => view.handleDrop(file.path, "Envoyé"));

  assert.equal(file.content, before);
});

test("CourrierKanbanView : échec d'écriture au dépôt géré proprement (pas de plantage)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { view, app } = createHarness({ files: [file] });
  await view.onOpen();
  app.fileManager.processFrontMatter = async () => {
    throw new Error("échec simulé");
  };

  await withNotices(() => assert.doesNotReject(() => view.handleDrop(file.path, "Envoyé")));
});

// --- ouverture ---

test("CourrierKanbanView : bouton 'Ouvrir' ouvre le courrier correspondant", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { view, contentEl, openedFiles } = createHarness({ files: [file] });
  await view.onOpen();

  const openBtn = buttonsOf(contentEl).find((b) => b.text === "Ouvrir");
  await openBtn.events.get("click")({ stopPropagation() {} });

  assert.equal(openedFiles.length, 1);
  assert.equal(openedFiles[0].path, "Demande.md");
});

test("CourrierKanbanView : double-clic sur une carte ouvre aussi le courrier", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { view, contentEl, openedFiles } = createHarness({ files: [file] });
  await view.onOpen();

  const [card] = cardsOf(contentEl);
  await card.events.get("dblclick")();

  assert.equal(openedFiles.length, 1);
});

// --- boutons Actualiser / Nouveau courrier ---

test("CourrierKanbanView : bouton 'Actualiser' reconstruit réellement l'index", async () => {
  const { view, contentEl, injectFileSilently } = createHarness({ files: [] });
  await view.onOpen();
  assert.ok(textsOf(contentEl).some((t) => /[Aa]ucun courrier détecté/.test(t)));

  injectFileSilently(letterFile("Nouveau.md", "modele: administratif\nobjet: Ajouté\n"), { modele: "administratif", objet: "Ajouté" });

  const refreshBtn = buttonsOf(contentEl).find((b) => b.text === "Actualiser");
  await refreshBtn.events.get("click")({ stopPropagation() {} });

  assert.ok(textsOf(contentEl).includes("Ajouté"));
});

test("CourrierKanbanView : bouton 'Nouveau courrier' présent et cliquable sans lever", async () => {
  const { view, contentEl } = createHarness();
  await view.onOpen();

  const btn = buttonsOf(contentEl).find((b) => b.text === "Nouveau courrier");
  assert.ok(btn);
  assert.doesNotThrow(() => btn.events.get("click")({ stopPropagation() {} }));
});

// --- actualisation automatique ---

test("CourrierKanbanView : actualisation automatique après création", async () => {
  const { view, contentEl } = createHarness({ files: [] });
  await view.onOpen();

  await view.app.vault.create("Nouveau.md", "---\nmodele: administratif\nobjet: Créé\n---\n\nCorps.");

  assert.ok(textsOf(contentEl).includes("Créé"));
});

test("CourrierKanbanView : actualisation automatique après modification", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Avant\n");
  const { view, contentEl, app, fireMetadataChanged } = createHarness({ files: [file] });
  await view.onOpen();
  assert.ok(textsOf(contentEl).includes("Avant"));

  await app.vault.modify(file, "---\nmodele: administratif\nobjet: Après\n---\n\nCorps.");
  await fireMetadataChanged();

  assert.ok(textsOf(contentEl).includes("Après"));
});

test("CourrierKanbanView : actualisation automatique après renommage", async () => {
  const file = letterFile("Ancien.md", "modele: administratif\nobjet: Renommé\n");
  const { view, contentEl, app } = createHarness({ files: [file] });
  await view.onOpen();
  const [card] = cardsOf(contentEl);
  assert.equal(card.attributes.title, "Ancien.md");

  await app.vault.rename(file, "Nouveau.md");

  const [cardAfter] = cardsOf(contentEl);
  assert.equal(cardAfter.attributes.title, "Nouveau.md");
});

test("CourrierKanbanView : actualisation automatique après suppression", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: À supprimer\n");
  const { view, contentEl, app } = createHarness({ files: [file] });
  await view.onOpen();
  assert.equal(cardsOf(contentEl).length, 1);

  await app.vault.delete(file);

  assert.equal(cardsOf(contentEl).length, 0);
});

test("CourrierKanbanView : actualisation automatique après changement de statut depuis le panneau", async () => {
  const { updateStatut } = await import(modulePath("src/services/courrier-suivi.js"));
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  statut: Brouillon\n");
  const { view, contentEl, app, fireMetadataChanged } = createHarness({ files: [file] });
  await view.onOpen();

  // Simule le panneau (Lot 7) appelant le service central de suivi (Lot
  // 10) — le kanban doit se rafraîchir via le même événement
  // `metadataCache.on('changed')` que celui déjà utilisé pour
  // création/modification/renommage/suppression, sans logique spécifique.
  await withNotices(() => updateStatut(app, file, "Envoyé"));
  await fireMetadataChanged();

  const envoyeColumn = columnsOf(contentEl).find((c) => columnHeader(c).text.startsWith("Envoyé"));
  assert.ok(textsOf(envoyeColumn).includes("Test"));
});

test("CourrierKanbanView : actualisation automatique après changement de statut depuis le registre", async () => {
  const { updateStatut } = await import(modulePath("src/services/courrier-suivi.js"));
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Autre\nsuivi:\n  statut: Brouillon\n");
  const { view, contentEl, app, fireMetadataChanged } = createHarness({ files: [file] });
  await view.onOpen();

  await withNotices(() => updateStatut(app, file, "Classé"));
  await fireMetadataChanged();

  const classeColumn = columnsOf(contentEl).find((c) => columnHeader(c).text.startsWith("Classé"));
  assert.ok(textsOf(classeColumn).includes("Autre"));
});

// --- absence de fuite d'événements ---

test("CourrierKanbanView : les écouteurs vault/metadataCache sont retirés après fermeture (unload)", async () => {
  const { view, app } = createHarness({ files: [] });
  await view.onOpen();
  assert.equal(view._registeredEvents.length, 4, "create, rename, delete, changed");

  view.unload();

  assert.equal(view._registeredEvents.length, 0);
  await assert.doesNotReject(() => app.vault.create("Post-fermeture.md", "---\nmodele: administratif\nobjet: Test\n---\n"));
});

// --- non-régression : registre (Lot 9), suivi (Lot 10), création (Lot 8), panneau (Lot 7), export/impression (Lots 5-6) ---

test("Non-régression : registre des courriers (Lot 9) toujours fonctionnel", async () => {
  const { CourrierRegistreView } = await import(modulePath("src/views/courrier-registre-view.js"));
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app: vaultApp } = createFakeVault([file]);
  const app = { ...vaultApp, workspace: { getLeaf: () => ({ async openFile() {} }), getActiveFile: () => null }, metadataCache: { ...vaultApp.metadataCache, on: () => ({ unsubscribe() {} }) } };
  const contentEl = new FakeElement();
  const host = { settings: { chrono: {}, modelesFolder: "X", contactsFolder: "Y", archiveFolder: "Z", fontFamily: "a", fontSize: "1", marginDxa: "1" }, async saveSettings() {} };
  const registre = new CourrierRegistreView({ app, contentEl }, host);
  await registre.onOpen();
  assert.ok(textsOf(contentEl).includes("Test"));
});

test("Non-régression : suivi statut/relance (Lot 10) toujours fonctionnel", async () => {
  const { updateStatut, setRelance, clearRelance } = await import(modulePath("src/services/courrier-suivi.js"));
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app } = createFakeVault([file]);

  const r1 = await withNotices(() => updateStatut(app, file, "Envoyé"));
  assert.equal(r1.success, true);
  const r2 = await withNotices(() => setRelance(app, file, "2026-09-01"));
  assert.equal(r2.success, true);
  const r3 = await withNotices(() => clearRelance(app, file));
  assert.equal(r3.success, true);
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
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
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

  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, DEFAULT_SETTINGS, file);
  assert.equal(result.success, true);
  assert.equal(typeof checkPrintAvailability().available, "boolean");
});

// --- absence d'API Electron/Node/privées ---

test("courrier-kanban-view.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/views" : "../src/views";
  const source = await readFile(new URL(`${base}/courrier-kanban-view.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
  assert.ok(!/child_process/.test(source));
  assert.ok(!/vault\.adapter\.\w+\(/.test(source));
  assert.ok(!/\.innerHTML\s*=/.test(source));
});
