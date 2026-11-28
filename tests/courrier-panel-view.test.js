import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { CourrierPanelView, activateCourrierPanel, VIEW_TYPE_COURRIER_PANEL } = await import(
  modulePath("src/views/courrier-panel-view.js")
);
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");
const { createFakeEventBus } = await import("./helpers/fake-event-bus.js");
const { FakeElement, textsOf, buttonWithText, allElements } = await import("./helpers/fake-dom.js");

function selectWithClass(container, cls) {
  return allElements(container).find((el) => el.tag === "select" && el.classes.has(cls));
}

function inputWithClass(container, cls) {
  return allElements(container).find((el) => el.tag === "input" && el.classes.has(cls));
}

function textareasOf(container) {
  return allElements(container).filter((el) => el.tag === "textarea");
}

function letterFile(path, frontmatterYaml, body) {
  return new TFile(path, `---\n${frontmatterYaml}---\n\n${body}`);
}

function createHarness({ activeFile = null, files = [], settings = {} } = {}) {
  const { app: vaultApp } = createFakeVault(activeFile ? [...files, activeFile] : files);
  const workspaceBus = createFakeEventBus();
  const metadataBus = createFakeEventBus();
  let currentActiveFile = activeFile;

  const openedFiles = [];
  const leaf = {
    async openFile(file) {
      openedFiles.push(file);
    },
  };

  const app = {
    ...vaultApp,
    workspace: {
      getActiveFile: () => currentActiveFile,
      on: (event, cb) => workspaceBus.on(event, cb),
      getLeaf: () => leaf,
    },
    metadataCache: {
      ...vaultApp.metadataCache,
      on: (event, cb) => metadataBus.on(event, cb),
    },
  };

  const contentEl = new FakeElement();
  const view = new CourrierPanelView(
    { app, contentEl },
    { settings: { fontFamily: "Garamond", fontSize: "22", marginDxa: "1417", chrono: {}, contactsFolder: "Ressources/Contacts", expediteurLieuSignature: "", ...settings }, async saveSettings() {} }
  );

  return {
    view,
    app,
    contentEl,
    openedFiles,
    setActiveFile: (file) => { currentActiveFile = file; },
    fireFileOpen: () => workspaceBus.trigger("file-open"),
    fireMetadataChanged: (file = currentActiveFile) => metadataBus.trigger("changed", file),
    workspaceListenerCount: () => workspaceBus.listenerCount("file-open"),
    metadataListenerCount: () => metadataBus.listenerCount("changed"),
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

// --- état sans fichier actif / fichier non compatible ---

test("CourrierPanelView : aucun fichier actif — état vide clair", async () => {
  const { view, contentEl } = createHarness({ activeFile: null });
  await view.onOpen();
  assert.ok(textsOf(contentEl).some((t) => /Ouvrez un courrier/.test(t)));
});

test("CourrierPanelView : fichier actif non compatible (pas .md) — même état vide, pas de plantage", async () => {
  const image = new TFile("photo.png", "");
  const { view, contentEl } = createHarness({ activeFile: image });
  await view.onOpen();
  assert.ok(textsOf(contentEl).some((t) => /Ouvrez un courrier/.test(t)));
});

test("CourrierPanelView : une note ordinaire (sans modele reconnu) n'est jamais affichée comme un courrier (Lot 13, voir AUDIT-FIDELITE.md)", async () => {
  const ordinaryNote = letterFile("Idée.md", "titre: Une idée de roman\n", "Corps de la note.");
  const { view, contentEl } = createHarness({ activeFile: ordinaryNote });
  await view.onOpen();

  assert.ok(textsOf(contentEl).some((t) => /n'est pas un courrier/.test(t)));
  assert.ok(!buttonWithText(contentEl, "Exporter en DOCX"), "aucune action de courrier ne doit apparaître");
});

test("CourrierPanelView : une note portant par coïncidence une propriété 'modele' non reconnue n'est pas prise pour un courrier", async () => {
  const feuilletsLikeNote = letterFile("Personnage.md", "modele: fiche-personnage\nnom: Elena\n", "Notes de personnage.");
  const { view, contentEl } = createHarness({ activeFile: feuilletsLikeNote });
  await view.onOpen();

  assert.ok(textsOf(contentEl).some((t) => /n'est pas un courrier/.test(t)));
});

// --- courrier valide ---

test("CourrierPanelView : courrier valide — résumé lisible avec toutes les zones", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Demande de subvention\ndestinataire: Monsieur le Maire\nref: 2026-001\ndate: 2 août 2026\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  const texts = textsOf(contentEl);
  assert.ok(texts.includes("Administratif officiel"));
  assert.ok(texts.includes("Demande de subvention"));
  assert.ok(texts.includes("2026-001"));
  assert.ok(texts.includes("2 août 2026"));
  assert.ok(texts.includes("Brouillon"), "statut par défaut affiché");

  // Destinataire (Lot 13) : champ éditable, donc sa valeur vit dans
  // `.value` d'un <textarea>, pas dans le texte statique du DOM. Ordre des
  // textarea dans le panneau (Lot 14A) : expéditeur, signature, puis
  // destinataire.
  const destinataireField = textareasOf(contentEl)[2];
  assert.equal(destinataireField.value, "Monsieur le Maire");
});

test("CourrierPanelView : affiche la locale et les formules du profil du courrier", async () => {
  const file = letterFile("US.md", "modele: commercial\nlocale: en-US\nobjet: Request\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  assert.ok(textsOf(contentEl).includes("États-Unis — anglais"));
  const selects = allElements(contentEl).filter((el) => el.tag === "select");
  const formulaOptions = selects.flatMap((select) => select.children.map((option) => option.text));
  assert.ok(formulaOptions.includes("Dear Sir or Madam:"));
  assert.ok(formulaOptions.includes("Sincerely,"));
  assert.ok(!formulaOptions.includes("Madame, Monsieur,"));
});

test("CourrierPanelView : un courrier historique reste français dans le résumé et les formules", async () => {
  const file = letterFile("Ancien.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  assert.ok(textsOf(contentEl).includes("France — français"));
  const formulaOptions = allElements(contentEl)
    .filter((el) => el.tag === "select")
    .flatMap((select) => select.children.map((option) => option.text));
  assert.ok(formulaOptions.includes("Madame, Monsieur,"));
});

test("CourrierPanelView : bloc relance toujours visible, avec ou sans relance active (Lot 10)", async () => {
  const withRelance = letterFile("A.md", "modele: administratif\nobjet: Test\nsuivi:\n  date_relance: 2026-09-01\n", "Corps.");
  const withoutRelance = letterFile("B.md", "modele: administratif\nobjet: Test\n", "Corps.");

  const h1 = createHarness({ activeFile: withRelance });
  await h1.view.onOpen();
  assert.ok(textsOf(h1.contentEl).includes("2026-09-01"));
  assert.ok(textsOf(h1.contentEl).includes("Prochaine relance"));

  const h2 = createHarness({ activeFile: withoutRelance });
  await h2.view.onOpen();
  assert.ok(textsOf(h2.contentEl).includes("Prochaine relance"), "le bloc reste visible même sans relance");
  assert.ok(textsOf(h2.contentEl).includes("Aucune"));
});

// --- champs manquants, sans bloquer l'ouverture du panneau ---

test("CourrierPanelView : champs manquants affichés, le panneau reste utilisable", async () => {
  const file = letterFile("Incomplet.md", "modele: administratif\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  const texts = textsOf(contentEl);
  assert.ok(texts.some((t) => /manquant/.test(t) && /Objet/.test(t)));
  // Le reste du panneau (boutons) reste bien présent malgré le champ manquant.
  assert.ok(buttonWithText(contentEl, "Exporter en DOCX"));
});

// --- boutons ---
//
// Les 4 boutons sont vérifiés à deux niveaux : présence structurelle dans
// le DOM (ce test) et effet réel en appelant directement la méthode privée
// associée (tests suivants) — le gestionnaire `click` réel encapsule la
// promesse (voir `actionButton`, `no-misused-promises`) et ne peut donc
// plus être attendu depuis son retour ; `private` en TypeScript n'existe
// qu'à la compilation, la méthode reste appelable ici (même pattern
// qu'aux Lots 5/6 pour les commandes).

test("CourrierPanelView : les 6 boutons attendus sont présents avec les bons libellés", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  for (const label of ["Nouveau courrier", "Ouvrir le courrier", "Actualiser", "Modifier les informations", "Exporter en DOCX", "Imprimer / enregistrer en PDF"]) {
    const btn = buttonWithText(contentEl, label);
    assert.ok(btn, `bouton "${label}" absent`);
    assert.ok(btn.events.get("click"), `bouton "${label}" sans gestionnaire de clic`);
  }
});

test("CourrierPanelView : 'Nouveau courrier' visible même sans fichier actif (Lot 8)", async () => {
  const { view, contentEl } = createHarness({ activeFile: null });
  await view.onOpen();
  assert.ok(buttonWithText(contentEl, "Nouveau courrier"), "le bouton doit rester accessible même sans courrier ouvert");
});

test("CourrierPanelView : 'Ouvrir le courrier' ouvre réellement le fichier actif", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, openedFiles } = createHarness({ activeFile: file });
  await view.onOpen();

  await view.openCurrentFile();
  assert.deepEqual(openedFiles, [file]);
});

test("CourrierPanelView : 'Actualiser' relance réellement le rendu avec les données à jour", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Objet initial\n", "Corps.");
  const { view, contentEl, app } = createHarness({ activeFile: file });
  await view.onOpen();
  assert.ok(textsOf(contentEl).includes("Objet initial"));

  // `vault.modify` plutôt qu'une mutation directe de `file.content` : c'est
  // ce qui resynchronise le cache de métadonnées de la fixture (voir
  // tests/helpers/fake-vault.js, syncMetadata) — une mutation directe
  // laisserait le cache périmé, comme le ferait un vrai coffre Obsidian si
  // le contenu changeait hors de l'API Vault.
  await app.vault.modify(file, "---\nmodele: administratif\nobjet: Objet modifié\n---\n\nCorps.");
  await view.render();

  assert.ok(textsOf(contentEl).includes("Objet modifié"));
});

test("CourrierPanelView : 'Exporter en DOCX' appelle réellement l'orchestrateur (Lot 5), un fichier est créé", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, app } = createHarness({ activeFile: file });
  await view.onOpen();

  await withNotices(async () => {
    await view.exportDocx();
  });

  assert.ok(app.vault.getAbstractFileByPath("Demande.docx"), "l'export DOCX réel doit avoir créé le fichier");
});

test("CourrierPanelView : 'Imprimer / enregistrer en PDF' appelle réellement l'orchestrateur (Lot 6)", async () => {
  // printCourrier() sans doc/win explicites (comme l'appelle la vue) a
  // besoin d'un window/document global pour aboutir — simulés ici pour ce
  // seul test, comme dans tests/main.test.js (Lot 6).
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousDOMParser = globalThis.DOMParser;
  let printCalls = 0;
  globalThis.document = {
    body: { children: [], appendChild(el) { this.children.push(el); }, querySelector() { return null; } },
    createElement() { return { className: "", children: [], appendChild() {}, remove() {} }; },
    importNode(n) { return n; },
  };
  globalThis.window = { print: () => { printCalls += 1; }, addEventListener: () => {} };
  globalThis.DOMParser = class { parseFromString() { return { body: { childNodes: [] } }; } };

  try {
    const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
    const { view } = createHarness({ activeFile: file });
    await view.onOpen();

    await view.printPdf();

    assert.equal(printCalls, 1);
  } finally {
    globalThis.window = previousWindow;
    globalThis.document = previousDocument;
    globalThis.DOMParser = previousDOMParser;
  }
});

// --- expéditeur / destinataire éditables (Lot 13) ---

test("CourrierPanelView : le champ Expéditeur est éditable et écrit dans la frontmatter au blur", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl, app } = createHarness({ activeFile: file });
  await view.onOpen();

  const [expediteurField] = textareasOf(contentEl);
  assert.ok(expediteurField.events.get("blur"), "champ expéditeur sans gestionnaire de blur");
  await view.saveField("expediteur", "Mairie de Ville\n1 place de la Mairie\n69000 Lyon");

  assert.match(app.vault.getAbstractFileByPath("Demande.md").content, /expediteur: /);
  assert.match(app.vault.getAbstractFileByPath("Demande.md").content, /Mairie de Ville/);
});

test("CourrierPanelView : le champ Destinataire est éditable et écrit dans la frontmatter au blur", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl, app } = createHarness({ activeFile: file });
  await view.onOpen();

  // Ordre des textarea dans le panneau (Lot 14A) : expéditeur, signature,
  // puis destinataire.
  const destinataireField = textareasOf(contentEl)[2];
  assert.ok(destinataireField.events.get("blur"), "champ destinataire sans gestionnaire de blur");
  await view.saveField("destinataire", "Monsieur le Préfet");

  assert.match(app.vault.getAbstractFileByPath("Demande.md").content, /destinataire: Monsieur le Préfet/);
});

test("CourrierPanelView : le panneau organise le formulaire en sections Document/Expéditeur/Destinataire/Suivi/Actions", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  const titles = allElements(contentEl).filter((el) => el.classes.has("courrier-panel-section-title")).map((el) => el.text);
  assert.deepEqual(titles, ["Document", "Expéditeur", "Destinataire", "Pièces jointes", "Suivi", "Actions"]);
});

// --- recherche de contact pour expéditeur/destinataire, lieu, signature, formules (Lot 14A) ---

function contactFile(path, yaml) {
  return new TFile(path, `---\n${yaml}---\n`);
}

test("CourrierPanelView : sélectionner un résultat de recherche remplit le champ expéditeur et enregistre le lien", async () => {
  const contact = contactFile("Ressources/Contacts/Mairie.md", "nom: Mairie de Ville\nadresse: 1 place de la Mairie\ncode_postal: 69000\nville: Lyon\n");
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, app } = createHarness({ activeFile: file, files: [new TFolder("Ressources/Contacts", []), contact] });
  await view.onOpen();

  const [found] = view.expediteurField.filterContacts("mairie");
  assert.ok(found, "le contact doit être trouvé par la recherche");
  await view.expediteurField.pickContact(found);

  const content = app.vault.getAbstractFileByPath("Demande.md").content;
  assert.match(content, /Mairie de Ville/);
  assert.match(content, /expediteur_linked_path: Ressources\/Contacts\/Mairie\.md/);
});

test("CourrierPanelView : bouton 'Mettre à jour le contact lié' absent tant qu'aucun contact n'est lié", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  assert.ok(!buttonWithText(contentEl, "Mettre à jour le contact lié"));
});

test("CourrierPanelView : mettre à jour le contact lié écrit dans le fichier du contact, pas dans le courrier", async () => {
  const contact = contactFile("Ressources/Contacts/Mairie.md", "nom: Mairie de Ville\nville: Lyon\n");
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  expediteur_linked_path: Ressources/Contacts/Mairie.md\n", "Corps.");
  const { view } = createHarness({ activeFile: file, files: [new TFolder("Ressources/Contacts", []), contact] });
  await view.onOpen();

  await view.expediteurField.updateLinkedContact(contact, { nom: "Mairie de Ville", ville: "Villeurbanne" });

  assert.match(contact.content, /ville: Villeurbanne/);
});

test("CourrierPanelView : créer un contact depuis 'Nouveau contact' n'affecte jamais le champ du courrier", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, app } = createHarness({ activeFile: file });
  await view.onOpen();

  await view.expediteurField.createContact({ nom: "Nouveau contact test" });

  assert.ok(app.vault.getAbstractFileByPath("Ressources/Contacts/Nouveau contact test.md"));
  assert.ok(!app.vault.getAbstractFileByPath("Demande.md").content.includes("Nouveau contact test"));
});

test("CourrierPanelView : vider le champ retire le lien vers un contact", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  expediteur_linked_path: Ressources/Contacts/Mairie.md\n", "Corps.");
  const { view, app } = createHarness({ activeFile: file });
  await view.onOpen();

  await view.expediteurField.saveField("");

  const content = app.vault.getAbstractFileByPath("Demande.md").content;
  assert.ok(!content.includes("expediteur_linked_path"));
});

test("CourrierPanelView : le lieu d'envoi est préempli avec le réglage par défaut si le courrier n'en précise pas", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file, settings: { expediteurLieuSignature: "Hôtel de Ville de Lyon" } });
  await view.onOpen();

  const lieuInput = inputWithClass(contentEl, "courrier-panel-field-input");
  assert.equal(lieuInput.value, "Hôtel de Ville de Lyon");
});

test("CourrierPanelView : le lieu d'envoi déjà présent dans le courrier n'est jamais écrasé par le réglage par défaut", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nlieu: Marseille\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file, settings: { expediteurLieuSignature: "Hôtel de Ville de Lyon" } });
  await view.onOpen();

  const lieuInput = inputWithClass(contentEl, "courrier-panel-field-input");
  assert.equal(lieuInput.value, "Marseille");
});

test("CourrierPanelView : les formules d'appel et de politesse sont proposées", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  const selects = allElements(contentEl).filter((el) => el.tag === "select" && el.classes.has("courrier-panel-formule-select"));
  assert.equal(selects.length, 2);
});

test("CourrierPanelView : appliquer une formule d'appel l'insère au début du corps", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps original.");
  const { view, app } = createHarness({ activeFile: file });
  await view.onOpen();

  await view.applyFormuleAppel(file, "Madame, Monsieur,");

  assert.match(app.vault.getAbstractFileByPath("Demande.md").content, /Madame, Monsieur,\n\nCorps original\./);
});

test("CourrierPanelView : appliquer une formule de politesse l'ajoute à la fin du corps", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps original.");
  const { view, app } = createHarness({ activeFile: file });
  await view.onOpen();

  await view.applyFormulePolitesse(file, "Veuillez agréer mes salutations.");

  assert.match(app.vault.getAbstractFileByPath("Demande.md").content, /Corps original\.\n\nVeuillez agréer mes salutations\./);
});

// --- modale « Modifier les informations » (Lot 14A) ---

test("CourrierPanelView : 'Modifier les informations' est présent et cliquable sans lever", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  const btn = buttonWithText(contentEl, "Modifier les informations");
  assert.ok(btn);
  assert.doesNotThrow(() => btn.events.get("click")());
});

// --- pièces jointes prévues (Lot 14C) ---

test("CourrierPanelView : pièces jointes listées avec nom cliquable, ajout et retrait", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - Roman1/Synopsis.md\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  assert.ok(textsOf(contentEl).includes("Synopsis.md"));
  assert.ok(buttonWithText(contentEl, "Retirer"));
  assert.ok(buttonWithText(contentEl, "Ajouter"));
});

test("CourrierPanelView : aucune pièce jointe — état vide clair", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  assert.ok(textsOf(contentEl).includes("Aucune pièce jointe prévue."));
});

test("CourrierPanelView : ajouter une pièce jointe écrit dans fm.pj", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n", "Corps.");
  const { view, app } = createHarness({ activeFile: file });
  await view.onOpen();

  await view.applyAddPieceJointe(file, "Roman1/Synopsis.md");

  const cache = app.metadataCache.getFileCache(file);
  assert.deepEqual(cache.frontmatter.pj, ["Roman1/Synopsis.md"]);
});

test("CourrierPanelView : retirer une pièce jointe la retire de fm.pj", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - Roman1/Synopsis.md\n", "Corps.");
  const { view, app } = createHarness({ activeFile: file });
  await view.onOpen();

  await view.applyRemovePieceJointe(file, "Roman1/Synopsis.md");

  const cache = app.metadataCache.getFileCache(file);
  assert.equal(Object.hasOwn(cache.frontmatter, "pj"), false);
});

test("CourrierPanelView : bouton 'Marquer comme envoyé' présent tant que le statut n'est pas déjà Envoyé", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  assert.ok(buttonWithText(contentEl, "Marquer comme envoyé"));
});

test("CourrierPanelView : statut déjà Envoyé — bouton absent, pièces jointes figées (pas de Retirer/Ajouter)", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\nsuivi:\n  statut: Envoyé\npj:\n  - Roman1/Synopsis.md\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  assert.ok(!buttonWithText(contentEl, "Marquer comme envoyé"));
  assert.ok(!buttonWithText(contentEl, "Retirer"));
  assert.ok(!buttonWithText(contentEl, "Ajouter"));
  assert.ok(textsOf(contentEl).some((t) => /figée/.test(t)));
});

test("CourrierPanelView : marquer comme envoyé copie la lettre et rafraîchit le panneau (statut Envoyé)", async () => {
  const file = letterFile("Roman1/Soumissions/Demande.md", "modele: commercial\nobjet: Test\n", "Corps.");
  const { view, app } = createHarness({ activeFile: file });
  await view.onOpen();

  await withNotices(() => view.applyMarkAsSent(file, { modele: "commercial", objet: "Test" }));

  assert.ok(app.vault.getAbstractFileByPath("Roman1/Versions envoyées/Demande/Demande.md"));
  const cache = app.metadataCache.getFileCache(file);
  assert.equal(cache.frontmatter.suivi.statut, "Envoyé");
});

// --- statut / relance (Lot 10) ---

test("CourrierPanelView : sélecteur de statut affiche les 6 statuts et la valeur actuelle", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  statut: En attente\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  const select = selectWithClass(contentEl, "courrier-panel-statut-select");
  assert.ok(select, "sélecteur de statut absent");
  assert.equal(select.value, "En attente");
  assert.deepEqual(
    select.children.map((o) => o.value),
    ["Brouillon", "À envoyer", "Envoyé", "En attente", "Répondu", "Classé"]
  );
});

test("CourrierPanelView : changer le statut appelle le service central et rafraîchit le panneau", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  statut: Brouillon\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  const select = selectWithClass(contentEl, "courrier-panel-statut-select");
  assert.ok(select.events.get("change"), "sélecteur sans gestionnaire de changement");
  await withNotices(() => view.changeStatut("Envoyé"));

  assert.match(file.content, /statut: Envoyé/);
  assert.ok(textsOf(contentEl).includes("Envoyé"), "le panneau doit refléter le nouveau statut après rafraîchissement");
});

test("CourrierPanelView : 'Supprimer la relance' visible seulement si une relance existe", async () => {
  const withRelance = letterFile("A.md", "modele: administratif\nobjet: Test\nsuivi:\n  date_relance: 2026-09-01\n", "Corps.");
  const withoutRelance = letterFile("B.md", "modele: administratif\nobjet: Test\n", "Corps.");

  const h1 = createHarness({ activeFile: withRelance });
  await h1.view.onOpen();
  assert.ok(buttonWithText(h1.contentEl, "Supprimer la relance"));

  const h2 = createHarness({ activeFile: withoutRelance });
  await h2.view.onOpen();
  assert.ok(!buttonWithText(h2.contentEl, "Supprimer la relance"));
  assert.ok(buttonWithText(h2.contentEl, "Définir une relance"), "toujours proposé, même sans relance active");
});

test("CourrierPanelView : 'Définir une relance' écrit la date choisie et rafraîchit le panneau", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();

  const dateInput = inputWithClass(contentEl, "courrier-panel-relance-input");
  dateInput.value = "2026-09-01";
  await withNotices(() => view.applyRelance(dateInput.value));

  assert.ok(textsOf(contentEl).includes("2026-09-01"));
  assert.ok(buttonWithText(contentEl, "Supprimer la relance"), "le bouton doit maintenant apparaître");
});

test("CourrierPanelView : 'Supprimer la relance' retire la relance et rafraîchit le panneau", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsuivi:\n  date_relance: 2026-09-01\n", "Corps.");
  const { view, contentEl } = createHarness({ activeFile: file });
  await view.onOpen();
  assert.ok(buttonWithText(contentEl, "Supprimer la relance"));

  await withNotices(() => view.applyClearRelance());

  assert.ok(!buttonWithText(contentEl, "Supprimer la relance"));
  assert.ok(textsOf(contentEl).includes("Aucune"));
});

test("CourrierPanelView : refus propre sans courrier valide (aucun fichier actif)", async () => {
  const { view } = createHarness({ activeFile: null });
  await view.onOpen();
  // Aucune méthode d'action ne doit planter même sans currentFile.
  await assert.doesNotReject(() => view.applyRelance("2026-09-01"));
  await assert.doesNotReject(() => view.applyClearRelance());
});

// --- rafraîchissement automatique ---

test("CourrierPanelView : rafraîchissement automatique au changement de fichier actif", async () => {
  const fileA = letterFile("A.md", "modele: administratif\nobjet: Courrier A\n", "Corps.");
  const fileB = letterFile("B.md", "modele: administratif\nobjet: Courrier B\n", "Corps.");
  const { view, contentEl, setActiveFile, fireFileOpen } = createHarness({ activeFile: fileA, files: [fileB] });
  await view.onOpen();
  assert.ok(textsOf(contentEl).includes("Courrier A"));

  setActiveFile(fileB);
  await fireFileOpen();

  assert.ok(textsOf(contentEl).includes("Courrier B"));
});

test("CourrierPanelView : rafraîchissement automatique après modification (metadataCache 'changed')", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Avant modification\n", "Corps.");
  const { view, contentEl, app, fireMetadataChanged } = createHarness({ activeFile: file });
  await view.onOpen();
  assert.ok(textsOf(contentEl).includes("Avant modification"));

  await app.vault.modify(file, "---\nmodele: administratif\nobjet: Après modification\n---\n\nCorps.");
  await fireMetadataChanged();

  assert.ok(textsOf(contentEl).includes("Après modification"));
});

test("CourrierPanelView : file-open sans cache puis changed du même courrier ne dupliquent pas les sections", async () => {
  const file = letterFile("Nouveau.md", "modele: commercial\nobjet: Lecture ancienne\n", "Corps.");
  const { view, app, contentEl, setActiveFile, fireFileOpen, fireMetadataChanged } = createHarness({ files: [file] });
  await view.onOpen();

  const pending = Promise.withResolvers();
  let cached = false;
  app.vault.read = () => pending.promise;
  app.metadataCache.getFileCache = () => cached ? { frontmatter: { modele: "commercial", objet: "Métadonnées courantes" } } : null;
  setActiveFile(file);
  const opened = fireFileOpen();
  cached = true;
  await fireMetadataChanged(file);
  pending.resolve(file.content);
  await opened;

  const titles = allElements(contentEl).filter(el => el.classes.has("courrier-panel-section-title")).map(el => el.text);
  assert.deepEqual(titles, ["Document", "Expéditeur", "Destinataire", "Pièces jointes", "Suivi", "Actions"]);
  assert.ok(textsOf(contentEl).includes("Métadonnées courantes"));
  assert.ok(!textsOf(contentEl).includes("Lecture ancienne"));
});

test("CourrierPanelView : un rendu d’un ancien fichier ou d’une vue fermée ne peut plus s’appliquer", async () => {
  const fileA = letterFile("A.md", "modele: commercial\nobjet: Premier\n", "Corps.");
  const fileB = letterFile("B.md", "modele: commercial\nobjet: Second\n", "Corps.");
  const { view, app, contentEl, setActiveFile, fireFileOpen } = createHarness({ activeFile: fileB, files: [fileA] });
  const getCache = app.metadataCache.getFileCache;
  app.metadataCache.getFileCache = file => file === fileA ? null : getCache(file);
  await view.onOpen();

  let pending = Promise.withResolvers();
  app.vault.read = () => pending.promise;
  setActiveFile(fileA);
  let opened = fireFileOpen();
  setActiveFile(fileB);
  await fireFileOpen();
  pending.resolve(fileA.content);
  await opened;
  assert.ok(textsOf(contentEl).includes("Second"));
  assert.ok(!textsOf(contentEl).includes("Premier"));

  pending = Promise.withResolvers();
  setActiveFile(fileA);
  opened = fireFileOpen();
  await view.onClose();
  pending.resolve(fileA.content);
  await opened;
  assert.deepEqual(textsOf(contentEl), []);
});

test("CourrierPanelView : seule la note active déclenche un rafraîchissement qui conserve le brouillon, le focus et le défilement", async () => {
  const file = letterFile("Active.md", "modele: commercial\nobjet: Avant\nsignature: Originale\n", "Corps.");
  const other = letterFile("Autre.md", "modele: commercial\nobjet: Autre\n", "Corps.");
  const { view, app, contentEl, fireMetadataChanged } = createHarness({ activeFile: file, files: [other] });
  await view.onOpen();
  const signature = textareasOf(contentEl)[1];
  signature.value = "Brouillon";
  signature.setSelectionRange(1, 4, "forward");
  signature.focus();
  contentEl.scrollTop = 75;
  await fireMetadataChanged(other);
  assert.equal(textareasOf(contentEl)[1], signature);

  await app.vault.modify(file, file.content.replace("objet: Avant", "objet: Après"));
  await fireMetadataChanged(file);
  const current = textareasOf(contentEl)[1];
  assert.ok(textsOf(contentEl).includes("Après"));
  assert.equal(current.value, "Brouillon");
  assert.doesNotMatch(file.content, /signature: Brouillon/u);
  assert.equal(current.ownerDocument.activeElement, current);
  assert.deepEqual([current.selectionStart, current.selectionEnd, current.selectionDirection], [1, 4, "forward"]);
  assert.equal(contentEl.scrollTop, 75);
});

test("CourrierPanelView : quitter le courrier en cours de saisie enregistre le champ sur ce courrier", async () => {
  const fileA = letterFile("A.md", "modele: commercial\nobjet: Premier\n", "Corps.");
  const fileB = letterFile("B.md", "modele: commercial\nobjet: Second\n", "Corps.");
  const { view, contentEl, setActiveFile, fireFileOpen } = createHarness({ activeFile: fileA, files: [fileB] });
  await view.onOpen();

  const signature = textareasOf(contentEl)[1];
  signature.value = "Signature du premier";
  signature.focus();
  setActiveFile(fileB);
  await fireFileOpen();

  assert.match(fileA.content, /signature: Signature du premier/u);
  assert.doesNotMatch(fileB.content, /signature:/u);
  assert.equal(textareasOf(contentEl)[1].value, "");
});

// --- absence de fuite d'événements après fermeture ---

test("CourrierPanelView : les écouteurs sont retirés après fermeture (unload), plus aucun rafraîchissement", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { view, workspaceListenerCount, metadataListenerCount, fireFileOpen } = createHarness({ activeFile: file });
  await view.onOpen();

  await view.onOpen();
  await view.onClose();
  await view.onOpen();

  assert.equal(workspaceListenerCount(), 1);
  assert.equal(metadataListenerCount(), 1);

  view.unload();

  assert.equal(workspaceListenerCount(), 0, "l'écouteur file-open doit être désabonné");
  assert.equal(metadataListenerCount(), 0, "l'écouteur changed doit être désabonné");
  // Un déclenchement après fermeture ne doit plus rien faire (aucun écouteur restant).
  assert.doesNotThrow(() => fireFileOpen());
});

// --- activateCourrierPanel : pas de doublon de vue ---

test("activateCourrierPanel : crée une feuille si aucune n'existe encore", async () => {
  const revealed = [];
  const setViewStateCalls = [];
  const newLeaf = {
    async setViewState(state) {
      setViewStateCalls.push(state);
    },
  };
  const app = {
    workspace: {
      getLeavesOfType: () => [],
      getRightLeaf: () => newLeaf,
      revealLeaf: async (leaf) => { revealed.push(leaf); },
    },
  };

  await activateCourrierPanel(app);

  assert.equal(setViewStateCalls.length, 1);
  assert.equal(setViewStateCalls[0].type, VIEW_TYPE_COURRIER_PANEL);
  assert.deepEqual(revealed, [newLeaf]);
});

test("activateCourrierPanel : réutilise la feuille existante plutôt que d'en créer une nouvelle (aucun doublon)", async () => {
  const existingLeaf = { path: "existing" };
  let getRightLeafCalls = 0;
  const revealed = [];
  const app = {
    workspace: {
      getLeavesOfType: () => [existingLeaf],
      getRightLeaf: () => { getRightLeafCalls += 1; return null; },
      revealLeaf: async (leaf) => { revealed.push(leaf); },
    },
  };

  await activateCourrierPanel(app);

  assert.equal(getRightLeafCalls, 0, "getRightLeaf ne doit jamais être appelé si une feuille existe déjà");
  assert.deepEqual(revealed, [existingLeaf]);
});

test("activateCourrierPanel : appelée deux fois de suite ne crée jamais deux feuilles", async () => {
  let leaves = [];
  const revealed = [];
  const app = {
    workspace: {
      getLeavesOfType: () => leaves,
      getRightLeaf: () => {
        const leaf = { async setViewState() {} };
        leaves = [leaf];
        return leaf;
      },
      revealLeaf: async (leaf) => { revealed.push(leaf); },
    },
  };

  await activateCourrierPanel(app);
  await activateCourrierPanel(app);

  assert.equal(leaves.length, 1, "une seule feuille doit exister après deux activations");
  assert.equal(revealed.length, 2, "les deux appels révèlent bien la même feuille");
  assert.equal(revealed[0], revealed[1]);
});

// --- absence d'API Electron/Node/privées ---

test("courrier-panel-view.ts : aucune API Electron, Node ou écriture directe", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/views" : "../src/views";
  const source = await readFile(new URL(`${base}/courrier-panel-view.ts`, import.meta.url), "utf8");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source));
  assert.ok(!/\bBrowserWindow\b/.test(source));
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source));
  assert.ok(!/child_process/.test(source));
  assert.ok(!/vault\.adapter\.\w+\(/.test(source));
  assert.ok(!/\.innerHTML\s*=/.test(source), "pas d'écriture innerHTML");
});
