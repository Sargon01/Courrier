import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { CourrierRegistreView, activateCourrierRegistre, VIEW_TYPE_COURRIER_REGISTRE } = await import(
  modulePath("src/views/courrier-registre-view.js")
);
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");
const { createFakeEventBus } = await import("./helpers/fake-event-bus.js");
const { FakeElement, textsOf, buttonsOf, allElements } = await import("./helpers/fake-dom.js");

function letterFile(path, yaml) {
  return new TFile(path, `---\n${yaml}---\n\nCorps.`);
}

test("CourrierRegistreView : affiche la navigation commune avec Registre actif", async () => {
  const { view, contentEl, stateCalls } = createHarness();
  await view.onOpen();
  const navigation = allElements(contentEl).find((element) => element.classes.has("courrier-main-nav"));
  assert.ok(navigation);
  assert.ok(allElements(navigation).find((element) => element.text === "Registre" && element.classes.has("is-active")));
  buttonsOf(navigation).find((element) => element.text === "Kanban").events.get("click")();
  await Promise.resolve();
  assert.deepEqual(stateCalls, [{ type: "courrier-kanban-view", active: true }]);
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
    // getActiveFile requis par NewCourrierModal (Lot 8), ouverte depuis le
    // bouton "Nouveau courrier" du registre — aucun fichier actif dans ce
    // contexte de test, d'où `null`.
    workspace: { getLeaf: () => leaf, getActiveFile: () => null },
    metadataCache: {
      ...vaultApp.metadataCache,
      on: (event, cb) => metadataBus.on(event, cb),
    },
  };
  const contentEl = new FakeElement();
  const host = { settings: { chrono: {}, modelesFolder: "Ressources/Modeles", contactsFolder: "Ressources/Contacts", archiveFolder: "Archives", fontFamily: "Garamond", fontSize: "22", marginDxa: "1417" }, async saveSettings() {} };
  const view = new CourrierRegistreView({ app, contentEl, setViewState: leaf.setViewState }, host);
  return {
    view,
    app,
    contentEl,
    openedFiles,
    stateCalls,
    fireMetadataChanged: () => metadataBus.trigger("changed"),
    /** Insère un fichier directement dans le coffre SANS passer par
     * `vault.create` (qui déclenche automatiquement "create" et
     * rafraîchirait la vue toute seule) — utile pour prouver que le bouton
     * "Actualiser" fait bien quelque chose par lui-même. */
    injectFileSilently: (file, fm) => {
      fileMap.set(file.path, file);
      setFrontmatter(file.path, fm);
    },
  };
}

function inputsOf(container) {
  return allElements(container).filter((el) => el.tag === "input");
}

function rowsOf(container) {
  return allElements(container).filter((el) => el.tag === "tr" && el.classes.has("courrier-registre-row"));
}

function cellTexts(row) {
  return row.children.filter((c) => c.tag === "td").map((c) => c.text);
}

// --- enregistrement / ouverture / doublon ---

test("CourrierRegistreView : type de vue, titre et icône corrects", () => {
  const { view } = createHarness();
  assert.equal(view.getViewType(), VIEW_TYPE_COURRIER_REGISTRE);
  assert.equal(view.getDisplayText(), "Registre des courriers");
  assert.equal(view.getIcon(), "list");
});

test("activateCourrierRegistre : crée une feuille (nouvel onglet) si aucune n'existe", async () => {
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

  await activateCourrierRegistre(app);

  assert.equal(setViewStateCalls[0].type, VIEW_TYPE_COURRIER_REGISTRE);
  assert.deepEqual(revealed, [newLeaf]);
});

test("activateCourrierRegistre : aucun doublon — réutilise la feuille existante", async () => {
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

  await activateCourrierRegistre(app);
  await activateCourrierRegistre(app);

  assert.equal(getLeafCalls, 0);
  assert.deepEqual(revealed, [existingLeaf, existingLeaf]);
});

// --- état vide ---

test("CourrierRegistreView : état vide clair quand le coffre ne contient aucun courrier", async () => {
  const { view, contentEl } = createHarness();
  await view.onOpen();
  assert.ok(textsOf(contentEl).some((t) => /[Aa]ucun courrier détecté/.test(t)));
});

test("CourrierRegistreView : dashboard affiche cinq indicateurs depuis l'index", async () => {
  const sending = letterFile("Sending.md", "modele: administratif\nobjet: À envoyer\nsuivi:\n  statut: À envoyer\n");
  const waiting = letterFile("Waiting.md", "modele: administratif\nobjet: En attente\nsuivi:\n  statut: En attente\n  date_relance: 2020-01-01\n");
  const { view, contentEl } = createHarness({ files: [sending, waiting] });
  await view.onOpen();

  const cards = allElements(contentEl).filter((element) => element.classes.has("courrier-registre-dashboard-card"));
  assert.equal(cards.length, 5);
  assert.deepEqual(cards.map((card) => card.children[1].text), ["Tous", "À envoyer", "En attente", "Relances en retard", "Incomplets"]);
  assert.deepEqual(cards.map((card) => card.children[0].text), ["2", "1", "1", "1", "0"]);
  assert.equal(cards[0].attributes["aria-pressed"], "true");
});

test("CourrierRegistreView : cliquer À envoyer filtre le tableau et active la carte", async () => {
  const sending = letterFile("Sending.md", "modele: administratif\nobjet: À envoyer\nsuivi:\n  statut: À envoyer\n");
  const waiting = letterFile("Waiting.md", "modele: administratif\nobjet: En attente\nsuivi:\n  statut: En attente\n");
  const { view, contentEl } = createHarness({ files: [sending, waiting] });
  await view.onOpen();

  const card = allElements(contentEl).find((element) => element.classes.has("courrier-registre-dashboard-card") && element.children[1].text === "À envoyer");
  card.events.get("click")();

  assert.equal(rowsOf(contentEl).length, 1);
  assert.equal(cellTexts(rowsOf(contentEl)[0])[2], "À envoyer");
  const activeCard = allElements(contentEl).find((element) => element.classes.has("courrier-registre-dashboard-card") && element.children[1].text === "À envoyer");
  assert.equal(activeCard.attributes["aria-pressed"], "true");
  const toolbarSelect = allElements(contentEl).find((element) => element.tag === "select" && element.classes.has("courrier-registre-select"));
  assert.equal(toolbarSelect.value, "");
});

test("CourrierRegistreView : message dédié quand la recherche ne donne aucun résultat (via le vrai champ de recherche)", async () => {
  const file = letterFile("A.md", "modele: administratif\nobjet: Alpha\n");
  const { view, contentEl } = createHarness({ files: [file] });
  await view.onOpen();

  const search = inputsOf(contentEl).find((i) => i.attributes.type === "text");
  search.value = "inexistant-dans-rien";
  search.events.get("input")();

  assert.ok(textsOf(contentEl).some((t) => /ne correspond aux filtres/.test(t)));
});

// --- détection / exclusion (déjà couvertes en détail dans courrier-index.test.js) ---

test("CourrierRegistreView : affiche les courriers valides, exclut les .md ordinaires", async () => {
  const letter = letterFile("Demande.md", "modele: administratif\nobjet: Vraie demande\n");
  const ordinary = new TFile("Notes/Idée.md", "---\ntitre: Idée\n---\n");
  const { view, contentEl } = createHarness({ files: [letter, ordinary] });
  await view.onOpen();

  assert.equal(rowsOf(contentEl).length, 1);
  assert.ok(textsOf(contentEl).includes("Vraie demande"));
});

test("CourrierRegistreView : courrier incomplet affiché sans erreur, avec un tiret pour les champs manquants", async () => {
  const incomplete = letterFile("Incomplet.md", "modele: administratif\n");
  const { view, contentEl } = createHarness({ files: [incomplete] });

  await assert.doesNotReject(() => view.onOpen());

  const [row] = rowsOf(contentEl);
  assert.ok(row.classes.has("courrier-registre-row-incomplete"));
  assert.ok(cellTexts(row).includes("—"));
});

// --- recherche, filtres ---

test("CourrierRegistreView : recherche textuelle sur destinataire/objet/référence", async () => {
  const a = letterFile("A.md", "modele: administratif\nobjet: Demande de subvention\n");
  const b = letterFile("B.md", "modele: administratif\nobjet: Autre chose\n");
  const { view, contentEl } = createHarness({ files: [a, b] });
  await view.onOpen();
  assert.equal(rowsOf(contentEl).length, 2);

  view.filterText = "subvention";
  view.renderTable();

  assert.equal(rowsOf(contentEl).length, 1);
  assert.ok(textsOf(contentEl).includes("Demande de subvention"));
});

test("CourrierRegistreView : filtre par type", async () => {
  const admin = letterFile("A.md", "modele: administratif\nobjet: Un\n");
  const commercial = letterFile("B.md", "modele: commercial\nobjet: Deux\n");
  const { view, contentEl } = createHarness({ files: [admin, commercial] });
  await view.onOpen();

  view.filterModele = "commercial";
  view.renderTable();

  const rows = rowsOf(contentEl);
  assert.equal(rows.length, 1);
  assert.ok(textsOf(contentEl).includes("Deux"));
});

test("CourrierRegistreView : filtre par statut", async () => {
  const draft = letterFile("A.md", "modele: administratif\nobjet: Brouillon un\n");
  const sent = letterFile("B.md", "modele: administratif\nobjet: Envoyé un\nsuivi:\n  statut: Envoyé\n");
  const { view, contentEl } = createHarness({ files: [draft, sent] });
  await view.onOpen();

  view.filterStatut = "Envoyé";
  view.renderTable();

  assert.equal(rowsOf(contentEl).length, 1);
  assert.ok(textsOf(contentEl).includes("Envoyé un"));
});

// --- tris ---

test("CourrierRegistreView : tri par date, ordre inversé au second clic sur l'en-tête", async () => {
  const a = letterFile("A.md", "modele: administratif\nobjet: Un\ndate: 2026-01-01\n");
  const b = letterFile("B.md", "modele: administratif\nobjet: Deux\ndate: 2026-06-01\n");
  const { view, contentEl } = createHarness({ files: [a, b] });
  await view.onOpen();

  view.sortKey = "date";
  view.sortDir = 1;
  view.renderTable();
  let objets = rowsOf(contentEl).map((r) => cellTexts(r)[2]);
  assert.deepEqual(objets, ["Un", "Deux"]);

  view.sortDir = -1;
  view.renderTable();
  objets = rowsOf(contentEl).map((r) => cellTexts(r)[2]);
  assert.deepEqual(objets, ["Deux", "Un"]);
});

test("CourrierRegistreView : tri par prochaine relance", async () => {
  const a = letterFile("A.md", "modele: administratif\nobjet: Tôt\nsuivi:\n  date_relance: 2026-01-01\n");
  const b = letterFile("B.md", "modele: administratif\nobjet: Tard\nsuivi:\n  date_relance: 2026-12-01\n");
  const { view, contentEl } = createHarness({ files: [a, b] });
  await view.onOpen();

  view.sortKey = "relance";
  view.sortDir = 1;
  view.renderTable();

  const objets = rowsOf(contentEl).map((r) => cellTexts(r)[2]);
  assert.deepEqual(objets, ["Tôt", "Tard"]);
});

// --- statut / relance inline (Lot 10) ---

test("CourrierRegistreView : sélecteur de statut inline par ligne, changer le statut rafraîchit le registre", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  statut: Brouillon\n");
  const { view, contentEl } = createHarness({ files: [file] });
  await view.onOpen();

  const statutTd = rowsOf(contentEl)[0].children.filter((c) => c.tag === "td")[5];
  const statutSelect = statutTd.children.find((c) => c.tag === "select");
  assert.ok(statutSelect, "sélecteur de statut absent de la ligne");
  assert.equal(statutSelect.value, "Brouillon");
  assert.ok(statutSelect.events.get("change"), "sélecteur sans gestionnaire de changement");

  await view.applyStatut(file, "Envoyé");

  assert.match(file.content, /statut: Envoyé/);
  const statutTdAfter = rowsOf(contentEl)[0].children.filter((c) => c.tag === "td")[5];
  assert.equal(statutTdAfter.children.find((c) => c.tag === "select").value, "Envoyé");
});

test("CourrierRegistreView : cellule relance cliquable ouvre l'édition inline, 'OK' écrit la date et referme", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { view, contentEl } = createHarness({ files: [file] });
  await view.onOpen();

  const [row] = rowsOf(contentEl);
  const relanceTd = row.children.filter((c) => c.tag === "td")[6];
  const editable = relanceTd.children.find((c) => c.classes.has("courrier-registre-relance-editable"));
  assert.ok(editable, "cellule relance cliquable absente");
  assert.equal(editable.text, "—");

  editable.events.get("click")({ stopPropagation() {} });

  const [rowAfterClick] = rowsOf(contentEl);
  const relanceTdEditing = rowAfterClick.children.filter((c) => c.tag === "td")[6];
  const dateInput = allElements(relanceTdEditing).find((c) => c.tag === "input");
  assert.ok(dateInput, "champ de saisie de date attendu en mode édition");

  dateInput.value = "2026-09-01";
  const okBtn = allElements(relanceTdEditing).find((c) => c.tag === "button" && c.text === "OK");
  await okBtn.events.get("click")({ stopPropagation() {} });

  assert.match(file.content, /date_relance: 2026-09-01/);
});

test("CourrierRegistreView : 'Supprimer la relance' (✕) visible seulement si une relance existe déjà", async () => {
  const withRelance = letterFile("A.md", "modele: administratif\nobjet: Avec\nsuivi:\n  date_relance: 2026-09-01\n");
  const { view: viewWith, contentEl: contentWith } = createHarness({ files: [withRelance] });
  await viewWith.onOpen();
  const rowWith = rowsOf(contentWith)[0];
  const relanceTdWith = rowWith.children.filter((c) => c.tag === "td")[6];
  relanceTdWith.children.find((c) => c.classes.has("courrier-registre-relance-editable")).events.get("click")({ stopPropagation() {} });
  const relanceTdWithAfter = rowsOf(contentWith)[0].children.filter((c) => c.tag === "td")[6];
  assert.ok(allElements(relanceTdWithAfter).some((c) => c.tag === "button" && c.text === "✕"));

  const withoutRelance = letterFile("B.md", "modele: administratif\nobjet: Sans\n");
  const { view: viewWithout, contentEl: contentWithout } = createHarness({ files: [withoutRelance] });
  await viewWithout.onOpen();
  const rowWithout = rowsOf(contentWithout)[0];
  const relanceTdWithout = rowWithout.children.filter((c) => c.tag === "td")[6];
  relanceTdWithout.children.find((c) => c.classes.has("courrier-registre-relance-editable")).events.get("click")({ stopPropagation() {} });
  const relanceTdWithoutAfter = rowsOf(contentWithout)[0].children.filter((c) => c.tag === "td")[6];
  assert.ok(!allElements(relanceTdWithoutAfter).some((c) => c.tag === "button" && c.text === "✕"));
});

// --- affichage d'un courrier en retard ---

test("CourrierRegistreView : courrier en retard (relance dépassée, statut non terminal) marqué visuellement", async () => {
  const late = letterFile("Late.md", "modele: administratif\nobjet: En retard\nsuivi:\n  statut: Envoyé\n  date_relance: 2020-01-01\n");
  const onTime = letterFile("OnTime.md", "modele: administratif\nobjet: A temps\nsuivi:\n  statut: Répondu\n  date_relance: 2020-01-01\n");
  const { view, contentEl } = createHarness({ files: [late, onTime] });
  await view.onOpen();

  const rows = rowsOf(contentEl);
  const lateRow = rows.find((r) => cellTexts(r)[2] === "En retard");
  const onTimeRow = rows.find((r) => cellTexts(r)[2] === "A temps");

  assert.ok(lateRow.classes.has("courrier-registre-row-late"));
  assert.ok(!onTimeRow.classes.has("courrier-registre-row-late"), "statut terminal (Répondu) ne doit jamais être en retard (Lot 10)");
});

// --- ouverture ---

test("CourrierRegistreView : bouton 'Ouvrir' ouvre le courrier correspondant", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { view, contentEl, openedFiles } = createHarness({ files: [file] });
  await view.onOpen();

  const openBtn = buttonsOf(contentEl).find((b) => b.text === "Ouvrir");
  await openBtn.events.get("click")({ stopPropagation() {} });

  assert.equal(openedFiles.length, 1);
  assert.equal(openedFiles[0].path, "Demande.md");
});

test("CourrierRegistreView : double-clic sur la ligne ouvre aussi le courrier", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n");
  const { view, contentEl, openedFiles } = createHarness({ files: [file] });
  await view.onOpen();

  const [row] = rowsOf(contentEl);
  await row.events.get("dblclick")();

  assert.equal(openedFiles.length, 1);
});

// --- boutons Actualiser / Nouveau courrier ---

test("CourrierRegistreView : bouton 'Actualiser' reconstruit réellement l'index (fichier injecté sans passer par l'auto-rafraîchissement)", async () => {
  const { view, contentEl, injectFileSilently } = createHarness({ files: [] });
  await view.onOpen();
  assert.equal(rowsOf(contentEl).length, 0);

  injectFileSilently(letterFile("Nouveau.md", "modele: administratif\nobjet: Ajouté\n"), { modele: "administratif", objet: "Ajouté" });
  assert.equal(rowsOf(contentEl).length, 0, "le fichier injecté silencieusement n'apparaît pas avant un rafraîchissement");

  const refreshBtn = buttonsOf(contentEl).find((b) => b.text === "Actualiser");
  await refreshBtn.events.get("click")({ stopPropagation() {} });

  assert.ok(textsOf(contentEl).includes("Ajouté"));
});

test("CourrierRegistreView : bouton 'Nouveau courrier' présent et cliquable sans lever", async () => {
  const { view, contentEl } = createHarness();
  await view.onOpen();

  const btn = buttonsOf(contentEl).find((b) => b.text === "Nouveau courrier");
  assert.ok(btn);
  assert.doesNotThrow(() => btn.events.get("click")({ stopPropagation() {} }));
});

// --- actualisation automatique : création / modification / renommage / suppression ---

test("CourrierRegistreView : actualisation automatique après création d'un courrier", async () => {
  const { view, contentEl } = createHarness({ files: [] });
  await view.onOpen();
  assert.equal(rowsOf(contentEl).length, 0);

  await view.app.vault.create("Nouveau.md", "---\nmodele: administratif\nobjet: Créé\n---\n\nCorps.");

  assert.ok(textsOf(contentEl).includes("Créé"));
});

test("CourrierRegistreView : actualisation automatique après modification (metadataCache 'changed')", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Avant\n");
  const { view, contentEl, app, fireMetadataChanged } = createHarness({ files: [file] });
  await view.onOpen();
  assert.ok(textsOf(contentEl).includes("Avant"));

  await app.vault.modify(file, "---\nmodele: administratif\nobjet: Après\n---\n\nCorps.");
  await fireMetadataChanged();

  assert.ok(textsOf(contentEl).includes("Après"));
});

test("CourrierRegistreView : actualisation automatique après renommage", async () => {
  const file = letterFile("Ancien.md", "modele: administratif\nobjet: Renommé\n");
  const { view, contentEl, app } = createHarness({ files: [file] });
  await view.onOpen();
  assert.equal(rowsOf(contentEl)[0].attributes.title, "Ancien.md");

  await app.vault.rename(file, "Nouveau.md");

  assert.equal(rowsOf(contentEl)[0].attributes.title, "Nouveau.md");
});

test("CourrierRegistreView : actualisation automatique après suppression", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: À supprimer\n");
  const { view, contentEl, app } = createHarness({ files: [file] });
  await view.onOpen();
  assert.equal(rowsOf(contentEl).length, 1);

  await app.vault.delete(file);

  assert.equal(rowsOf(contentEl).length, 0);
});

// --- absence de fuite d'événements ---

test("CourrierRegistreView : les écouteurs vault/metadataCache sont retirés après fermeture (unload)", async () => {
  const { view, app } = createHarness({ files: [] });
  await view.onOpen();
  assert.equal(view._registeredEvents.length, 4, "create, rename, delete, changed");

  view.unload();

  assert.equal(view._registeredEvents.length, 0);
  // Un événement déclenché après fermeture ne doit plus rien faire (ne lève pas).
  await assert.doesNotReject(() => app.vault.create("Post-fermeture.md", "---\nmodele: administratif\nobjet: Test\n---\n"));
});

// --- non-régression : panneau (Lot 7), création (Lot 8), export/impression (Lots 5-6) ---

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

test("Non-régression : création de courrier (Lot 8) toujours fonctionnelle", async () => {
  const { createNewCourrier } = await import(modulePath("src/services/courrier-files.js"));
  const { app } = createFakeVault([]);
  const result = await createNewCourrier(app, { settings: { chrono: {} }, async saveSettings() {} }, {
    templateKey: "administratif", title: "Test création", expediteur: "", destinataire: "", objet: "", date: "", ref: "", folderPath: "", templatePath: "",
  });
  assert.equal(result.success, true);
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

test("courrier-registre-view.ts : aucune API Electron, Node ou privée", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/views" : "../src/views";
  const source = await readFile(new URL(`${base}/courrier-registre-view.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
  assert.ok(!/child_process/.test(source));
  assert.ok(!/\.innerHTML\s*=/.test(source));
});
