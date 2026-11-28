import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { NewCourrierModal } = await import(modulePath("src/modals/new-courrier-modal.js"));
const { TEMPLATES } = await import(modulePath("src/constants.js"));
const { LETTER_LOCALES } = await import(modulePath("src/services/letter-locale.js"));
const { LETTER_PROFILES, formatLetterDate } = await import(modulePath("src/services/letter-profiles.js"));
const { extractFrontmatter, extractBody } = await import(modulePath("src/utils/frontmatter.js"));
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");
const { FakeElement } = await import("./helpers/fake-dom.js");

function createHost(activeFile, chrono = {}, extraFiles = []) {
  const { app: vaultApp } = createFakeVault(activeFile ? [...extraFiles, activeFile] : extraFiles);
  const app = { ...vaultApp, workspace: { getActiveFile: () => activeFile, getLeaf: () => ({ async openFile() {} }) } };
  const host = { settings: { chrono, modelesFolder: "Ressources/Modeles" }, async saveSettings() {} };
  return { app, host };
}

function openModal(app, host) {
  const modal = new NewCourrierModal(app, host);
  modal.contentEl = new FakeElement();
  modal.onOpen();
  return modal;
}

function findSetting(modal, name) {
  const setting = (modal.contentEl._settings ?? []).find((s) => s.name === name);
  assert.ok(setting, `réglage "${name}" introuvable dans la modale`);
  return setting;
}

function withNotices(fn) {
  const notices = [];
  const previous = Notice.onCreate;
  Notice.onCreate = (m) => notices.push(m);
  return Promise.resolve(fn(notices)).finally(() => {
    Notice.onCreate = previous;
  });
}

// --- ouverture de la modale, valeurs initiales ---

test("NewCourrierModal : ouverture — tous les champs attendus sont présents", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);

  for (const name of ["Type de courrier", "Pays / langue du courrier", "Titre ou nom du fichier", "Destinataire", "Objet", "Date", "Référence (facultatif)", "Dossier de destination"]) {
    findSetting(modal, name);
  }
});

test("NewCourrierModal : valeur initiale du type — administratif", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const dropdown = findSetting(modal, "Type de courrier").controls[0];
  assert.equal(dropdown.value, "administratif");
});

test("NewCourrierModal : le choix Pays / langue propose les six profils dans l'ordre", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const dropdown = findSetting(modal, "Pays / langue du courrier").controls[0];

  assert.deepEqual(dropdown.options.map((option) => option.value), [...LETTER_LOCALES]);
  assert.deepEqual(dropdown.options.map((option) => option.label), LETTER_LOCALES.map((locale) => LETTER_PROFILES[locale].label));
  assert.equal(dropdown.value, "fr-FR");
});

test("NewCourrierModal : date préremplie avec la date du jour (même format que la création automatique)", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const dateControl = findSetting(modal, "Date").controls[0];
  const expected = formatLetterDate(new Date(), "fr-FR");
  assert.equal(dateControl.value, expected);
});

test("NewCourrierModal : la date suit la locale tant qu'elle n'est pas modifiée manuellement", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const locale = findSetting(modal, "Pays / langue du courrier").controls[0];
  const date = findSetting(modal, "Date").controls[0];

  locale.select("en-US");
  assert.equal(date.value, formatLetterDate(new Date(), "en-US"));
  locale.select("de-DE");
  assert.equal(date.value, formatLetterDate(new Date(), "de-DE"));
});

test("NewCourrierModal : une date modifiée manuellement reste inchangée lors d'un changement de locale", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const locale = findSetting(modal, "Pays / langue du courrier").controls[0];
  const date = findSetting(modal, "Date").controls[0];

  date.change("Ma date spéciale");
  locale.select("en-US");
  locale.select("tr-TR");
  assert.equal(date.value, "Ma date spéciale");
});

test("NewCourrierModal : une soumission reconstruit corps et sujet lors d'un changement de locale", () => {
  const { app, host } = createHost(null);
  const modal = new NewCourrierModal(app, host, {
    templateKey: "commercial",
    title: "Mon roman",
    objet: "Soumission éditoriale — Mon roman",
    initialBody: "Je vous soumets mon manuscrit « Mon roman ».",
    submissionBodyForLocale: (locale) => locale === "en-US" ? "I am submitting my manuscript “Mon roman”." : "Je vous soumets mon manuscrit « Mon roman »." ,
    submissionSubjectForLocale: (locale) => locale === "en-US" ? "Manuscript submission — Mon roman" : "Soumission éditoriale — Mon roman",
  });
  modal.contentEl = new FakeElement();
  modal.onOpen();

  findSetting(modal, "Pays / langue du courrier").controls[0].select("en-US");

  assert.equal(modal.initialBody, "I am submitting my manuscript “Mon roman”.");
  assert.equal(findSetting(modal, "Objet").controls[0].value, "Manuscript submission — Mon roman");
});

test("NewCourrierModal : un objet modifié manuellement est protégé lors du changement de locale", () => {
  const { app, host } = createHost(null);
  const modal = new NewCourrierModal(app, host, {
    templateKey: "commercial",
    title: "Mon roman",
    objet: "Soumission éditoriale — Mon roman",
    initialBody: "Corps français.",
    submissionBodyForLocale: () => "Corps anglais.",
    submissionSubjectForLocale: () => "Manuscript submission — Mon roman",
  });
  modal.contentEl = new FakeElement();
  modal.onOpen();

  const objet = findSetting(modal, "Objet").controls[0];
  objet.change("Proposition de publication — Mon roman");
  findSetting(modal, "Pays / langue du courrier").controls[0].select("en-US");

  assert.equal(objet.value, "Proposition de publication — Mon roman");
  assert.equal(modal.initialBody, "Corps anglais.");
});

test("NewCourrierModal : le prefill de locale initialise le dropdown, la date et la création", async () => {
  const { app, host } = createHost(null);
  const modal = new NewCourrierModal(app, host, { locale: "tr-TR", title: "Courrier turc" });
  modal.contentEl = new FakeElement();
  modal.onOpen();

  assert.equal(findSetting(modal, "Pays / langue du courrier").controls[0].value, "tr-TR");
  assert.equal(findSetting(modal, "Date").controls[0].value, formatLetterDate(new Date(), "tr-TR"));
  await withNotices(() => modal.submit());
  const created = app.vault.getAbstractFileByPath("Courrier turc.md");
  assert.equal(extractFrontmatter(created.content).locale, "tr-TR");
  assert.equal(extractFrontmatter(created.content).modele, "administratif");
});

test("NewCourrierModal : submit transmet la locale séparément du type de courrier", async () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  findSetting(modal, "Pays / langue du courrier").controls[0].select("en-US");
  findSetting(modal, "Type de courrier").controls[0].select("commercial");
  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Courrier commercial US");

  await withNotices(() => modal.submit());
  const frontmatter = extractFrontmatter(app.vault.getAbstractFileByPath("Courrier commercial US.md").content);
  assert.equal(frontmatter.modele, "commercial");
  assert.equal(frontmatter.locale, "en-US");
});

test("NewCourrierModal : dossier de destination préempli avec le dossier du fichier actif", () => {
  const activeFile = new TFile("Courrier/Existant.md", "");
  const { app, host } = createHost(activeFile, {}, [new TFolder("Courrier", [])]);
  const modal = openModal(app, host);
  const folderControl = findSetting(modal, "Dossier de destination").controls[0];
  assert.equal(folderControl.value, "Courrier");
});

test("NewCourrierModal : aucun fichier actif — dossier de destination vide par défaut", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const folderControl = findSetting(modal, "Dossier de destination").controls[0];
  assert.equal(folderControl.value, "");
});

// --- choix des quatre types ---

test("NewCourrierModal : les 4 types de courrier sont proposés avec leurs libellés", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const dropdown = findSetting(modal, "Type de courrier").controls[0];

  assert.deepEqual(
    dropdown.options.map((o) => o.value).sort(),
    ["administratif", "commercial", "note", "particulier"].sort()
  );
  for (const opt of dropdown.options) {
    assert.equal(opt.label, TEMPLATES[opt.value].label);
  }
});

test("NewCourrierModal : sélectionner 'note' met bien à jour le type retenu", async () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const dropdown = findSetting(modal, "Type de courrier").controls[0];

  dropdown.select("note");

  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Note test");
  await withNotices(() => modal.submit());

  const created = app.vault.getAbstractFileByPath("Note test.md");
  assert.ok(created);
  assert.equal(extractFrontmatter(created.content).modele, "note");
});

// --- modèle facultatif ---

test("NewCourrierModal : aucun réglage 'Modèle' proposé si le dossier des modèles est vide", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const settingNames = modal.contentEl._settings.map((s) => s.name);
  assert.ok(!settingNames.includes("Modèle de texte (facultatif)"));
});

test("NewCourrierModal : réglage 'Modèle' proposé et appliqué quand des modèles existent", async () => {
  const modelesFolder = new TFolder("Ressources/Modeles", []);
  const template = new TFile("Ressources/Modeles/Relance.md", "---\n---\n\nCorps du modèle.");
  const { app, host } = createHost(null, {}, [modelesFolder, template]);
  const modal = openModal(app, host);

  const templateSetting = findSetting(modal, "Modèle de texte (facultatif)");
  const dropdown = templateSetting.controls[0];
  assert.ok(dropdown.options.some((o) => o.value === "Ressources/Modeles/Relance.md"));

  dropdown.select("Ressources/Modeles/Relance.md");
  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Avec modèle");
  await withNotices(() => modal.submit());

  const created = app.vault.getAbstractFileByPath("Avec modèle.md");
  assert.ok(extractBody(created.content).includes("Corps du modèle."));
});

// --- expéditeur par défaut et avertissement de complétude (Lot 13) ---

test("NewCourrierModal : le champ Expéditeur est préempli depuis l'identité par défaut des réglages", () => {
  const { app, host: baseHost } = createHost(null);
  const host = {
    ...baseHost,
    settings: { ...baseHost.settings, expediteurNom: "Mairie de Ville", expediteurAdresse: "1 place de la Mairie", expediteurCodePostal: "69000", expediteurVille: "Lyon" },
  };
  const modal = openModal(app, host);

  const expediteurControl = findSetting(modal, "Expéditeur").controls[0];
  assert.equal(expediteurControl.value, "Mairie de Ville\n1 place de la Mairie\n69000 Lyon");
});

test("NewCourrierModal : le champ Expéditeur reste vide si aucune identité par défaut n'est configurée", () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const expediteurControl = findSetting(modal, "Expéditeur").controls[0];
  assert.equal(expediteurControl.value, "");
});

test("NewCourrierModal : le courrier créé reprend l'expéditeur saisi dans la modale", async () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);

  findSetting(modal, "Expéditeur").controls[0].change("Jean Dupont\n2 rue des Fleurs");
  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Avec expéditeur");
  await withNotices(() => modal.submit());

  const created = app.vault.getAbstractFileByPath("Avec expéditeur.md");
  assert.match(extractFrontmatter(created.content).expediteur, /Jean Dupont/);
});

test("NewCourrierModal : avertissement visible (non bloquant) si l'objet est laissé vide", async () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);

  assert.match(modal.warningEl.text, /Objet/);

  findSetting(modal, "Objet").controls[0].change("Un objet");
  assert.equal(modal.warningEl.text, "");

  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Test avertissement");
  await withNotices(() => modal.submit());
  assert.ok(app.vault.getAbstractFileByPath("Test avertissement.md"), "l'avertissement ne doit jamais bloquer la création");
});

// --- sélecteur de contact facultatif (Lot 12) ---

function createHostWithContacts(contactFiles) {
  const folder = new TFolder("Ressources/Contacts", []);
  const { app: vaultApp } = createFakeVault([folder, ...contactFiles]);
  const app = { ...vaultApp, workspace: { getActiveFile: () => null, getLeaf: () => ({ async openFile() {} }) } };
  const host = { settings: { chrono: {}, modelesFolder: "Ressources/Modeles", contactsFolder: "Ressources/Contacts" }, async saveSettings() {} };
  return { app, host };
}

test("NewCourrierModal : aucun sélecteur de contact si le dossier des contacts est vide", () => {
  const { app, host } = createHostWithContacts([]);
  const modal = openModal(app, host);
  const settingNames = modal.contentEl._settings.map((s) => s.name);
  assert.ok(!settingNames.includes("Contact destinataire (facultatif)"));
});

test("NewCourrierModal : sélecteur de contact proposé quand au moins un contact existe", () => {
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: Dupont\nville: Lyon\n---\n");
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);
  const dropdown = findSetting(modal, "Contact destinataire (facultatif)").controls[0];
  assert.ok(dropdown.options.some((o) => o.label.includes("Dupont")));
});

test("NewCourrierModal : sélectionner un contact remplit le destinataire (nom, adresse, code postal, ville)", () => {
  const contact = new TFile(
    "Ressources/Contacts/Dupont.md",
    "---\nnom: Dupont\nprenom: Jean\norganisation: Mairie\nadresse: 1 rue de la Mairie\ncode_postal: 69000\nville: Lyon\n---\n"
  );
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);

  const dropdown = findSetting(modal, "Contact destinataire (facultatif)").controls[0];
  dropdown.select("Ressources/Contacts/Dupont.md");

  const destinataireControl = findSetting(modal, "Destinataire").controls[0];
  assert.equal(
    destinataireControl.value,
    "Jean Dupont\nMairie\n1 rue de la Mairie\n69000 Lyon"
  );
  assert.equal(modal.destinataire, destinataireControl.value);
});

test("NewCourrierModal : un contact sélectionné est reformatté avec la locale sans être relu", () => {
  const contact = new TFile(
    "Ressources/Contacts/Ada.md",
    "---\nnom: Lovelace\nprenom: Ada\nadresse: 12 Computing Street\ncode_postal: 10001\nville: New York\nregion: NY\npays: USA\n---\n"
  );
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);
  const locale = findSetting(modal, "Pays / langue du courrier").controls[0];
  const contactDropdown = findSetting(modal, "Contact destinataire (facultatif)").controls[0];
  const destination = findSetting(modal, "Destinataire").controls[0];

  contactDropdown.select("Ressources/Contacts/Ada.md");
  assert.match(destination.value, /10001 New York/);
  locale.select("en-US");
  assert.match(destination.value, /New York NY  10001/);
  assert.equal(modal.submissionRecipientName, "Ada Lovelace");
});

test("NewCourrierModal : une modification manuelle du contact empêche tout reformatage", () => {
  const contact = new TFile(
    "Ressources/Contacts/Ada.md",
    "---\nnom: Lovelace\nprenom: Ada\nadresse: 12 Computing Street\ncode_postal: 10001\nville: New York\nregion: NY\npays: USA\n---\n"
  );
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);
  const locale = findSetting(modal, "Pays / langue du courrier").controls[0];
  const contactDropdown = findSetting(modal, "Contact destinataire (facultatif)").controls[0];
  const destination = findSetting(modal, "Destinataire").controls[0];

  contactDropdown.select("Ressources/Contacts/Ada.md");
  destination.change("Adresse corrigée manuellement");
  locale.select("en-US");
  assert.equal(destination.value, "Adresse corrigée manuellement");
  assert.equal(modal.submissionRecipientName, "");
});

test("NewCourrierModal : la préférence locale valide du destinataire est présélectionnée", async () => {
  const contact = new TFile(
    "Ressources/Contacts/Mehmet.md",
    "---\nnom: Yılmaz\nprenom: Mehmet\nadresse: Moda Cad. No: 10\ncode_postal: 34710\nville: Kadıköy\nregion: İstanbul\npays: Türkiye\nlocale_courrier: tr-TR\n---\n"
  );
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);
  const locale = findSetting(modal, "Pays / langue du courrier").controls[0];
  findSetting(modal, "Contact destinataire (facultatif)").controls[0].select("Ressources/Contacts/Mehmet.md");

  assert.equal(locale.value, "tr-TR");
  assert.match(findSetting(modal, "Destinataire").controls[0].value, /34710 Kadıköy \/ İstanbul/);
  const expectedMonth = new Intl.DateTimeFormat("tr-TR", { month: "long" }).format(new Date());
  assert.ok(findSetting(modal, "Date").controls[0].value.includes(expectedMonth));
  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Courrier Mehmet");
  await withNotices(() => modal.submit());
  assert.equal(extractFrontmatter(app.vault.getAbstractFileByPath("Courrier Mehmet.md").content).locale, "tr-TR");
});

test("NewCourrierModal : un choix manuel de locale reste prioritaire sur la préférence du destinataire", () => {
  const contact = new TFile("Ressources/Contacts/Mehmet.md", "---\nnom: Yılmaz\nville: Kadıköy\nlocale_courrier: tr-TR\n---\n");
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);
  findSetting(modal, "Pays / langue du courrier").controls[0].select("en-GB");
  findSetting(modal, "Contact destinataire (facultatif)").controls[0].select("Ressources/Contacts/Mehmet.md");
  assert.equal(findSetting(modal, "Pays / langue du courrier").controls[0].value, "en-GB");
  assert.match(findSetting(modal, "Destinataire").controls[0].value, /Kadıköy/);
});

test("NewCourrierModal : un prefill de locale reste prioritaire sur la préférence du destinataire", () => {
  const contact = new TFile("Ressources/Contacts/Mehmet.md", "---\nnom: Yılmaz\nville: Kadıköy\nlocale_courrier: tr-TR\n---\n");
  const { app, host } = createHostWithContacts([contact]);
  const modal = new NewCourrierModal(app, host, { locale: "en-US" });
  modal.contentEl = new FakeElement();
  modal.onOpen();
  findSetting(modal, "Contact destinataire (facultatif)").controls[0].select("Ressources/Contacts/Mehmet.md");
  assert.equal(findSetting(modal, "Pays / langue du courrier").controls[0].value, "en-US");
});

test("NewCourrierModal : deux préférences destinataires successives remplacent la présélection", () => {
  const first = new TFile("Ressources/Contacts/Mehmet.md", "---\nnom: Yılmaz\nlocale_courrier: tr-TR\n---\n");
  const second = new TFile("Ressources/Contacts/Ada.md", "---\nnom: Lovelace\nlocale_courrier: en-US\n---\n");
  const { app, host } = createHostWithContacts([first, second]);
  const modal = openModal(app, host);
  const locale = findSetting(modal, "Pays / langue du courrier").controls[0];
  const contacts = findSetting(modal, "Contact destinataire (facultatif)").controls[0];
  contacts.select("Ressources/Contacts/Mehmet.md");
  assert.equal(locale.value, "tr-TR");
  contacts.select("Ressources/Contacts/Ada.md");
  assert.equal(locale.value, "en-US");
});

test("NewCourrierModal : une préférence absente ou invalide ne change pas la locale", () => {
  const noPreference = new TFile("Ressources/Contacts/NoPreference.md", "---\nnom: Aucun\n---\n");
  const invalid = new TFile("Ressources/Contacts/Invalid.md", "---\nnom: Invalide\nlocale_courrier: xx-XX\n---\n");
  const { app, host } = createHostWithContacts([noPreference, invalid]);
  const modal = openModal(app, host);
  const locale = findSetting(modal, "Pays / langue du courrier").controls[0];
  const contacts = findSetting(modal, "Contact destinataire (facultatif)").controls[0];
  locale.select("en-US");
  contacts.select("Ressources/Contacts/NoPreference.md");
  assert.equal(locale.value, "en-US");
  contacts.select("Ressources/Contacts/Invalid.md");
  assert.equal(locale.value, "en-US");
});

test("NewCourrierModal : le contact expéditeur ne pilote jamais la locale", () => {
  const contact = new TFile("Ressources/Contacts/Mehmet.md", "---\nnom: Yılmaz\nlocale_courrier: tr-TR\n---\n");
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);
  findSetting(modal, "Contact expéditeur (facultatif)").controls[0].select("Ressources/Contacts/Mehmet.md");
  assert.equal(findSetting(modal, "Pays / langue du courrier").controls[0].value, "fr-FR");
});

test("NewCourrierModal : la date manuelle reste prioritaire sur la préférence du destinataire", () => {
  const contact = new TFile("Ressources/Contacts/Mehmet.md", "---\nnom: Yılmaz\nlocale_courrier: tr-TR\n---\n");
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);
  const date = findSetting(modal, "Date").controls[0];
  date.change("31/08/26 — départ");
  findSetting(modal, "Contact destinataire (facultatif)").controls[0].select("Ressources/Contacts/Mehmet.md");
  assert.equal(findSetting(modal, "Pays / langue du courrier").controls[0].value, "tr-TR");
  assert.equal(date.value, "31/08/26 — départ");
});

test("NewCourrierModal : sélecteur de contact expéditeur (Lot 14) remplit le champ Expéditeur", () => {
  const contact = new TFile(
    "Ressources/Contacts/Mairie.md",
    "---\nnom: Mairie de Ville\nadresse: 1 place de la Mairie\ncode_postal: 69000\nville: Lyon\n---\n"
  );
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);

  const dropdown = findSetting(modal, "Contact expéditeur (facultatif)").controls[0];
  dropdown.select("Ressources/Contacts/Mairie.md");

  const expediteurControl = findSetting(modal, "Expéditeur").controls[0];
  assert.equal(expediteurControl.value, "Mairie de Ville\n1 place de la Mairie\n69000 Lyon");
  assert.equal(modal.expediteur, expediteurControl.value);
});

test("NewCourrierModal : le destinataire reste librement modifiable après sélection d'un contact", () => {
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: Dupont\nadresse: 1 rue X\ncode_postal: 69000\nville: Lyon\n---\n");
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);

  findSetting(modal, "Contact destinataire (facultatif)").controls[0].select("Ressources/Contacts/Dupont.md");
  findSetting(modal, "Destinataire").controls[0].change("Texte modifié à la main");

  assert.equal(modal.destinataire, "Texte modifié à la main");
});

test("NewCourrierModal : le courrier créé reste autonome — aucun lien vers le contact, même si le contact disparaît ensuite", async () => {
  const contact = new TFile("Ressources/Contacts/Dupont.md", "---\nnom: Dupont\nadresse: 1 rue X\ncode_postal: 69000\nville: Lyon\n---\n");
  const { app, host } = createHostWithContacts([contact]);
  const modal = openModal(app, host);

  findSetting(modal, "Contact destinataire (facultatif)").controls[0].select("Ressources/Contacts/Dupont.md");
  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Courrier autonome");
  await withNotices(() => modal.submit());

  // Le contact disparaît après coup — le courrier déjà créé ne doit rien
  // en dépendre : aucune clé de lien (`suivi.destinataire_linked_path` ou
  // équivalent) n'est écrite, la valeur du destinataire est une copie.
  await app.vault.delete(contact);

  const created = app.vault.getAbstractFileByPath("Courrier autonome.md");
  const fm = extractFrontmatter(created.content);
  assert.match(fm.destinataire, /Dupont/);
  assert.ok(!("suivi" in fm) || !Object.keys(fm.suivi ?? {}).some((k) => k.includes("linked")));
});

// --- soumission : succès, ouverture, notice, fermeture ---

test("NewCourrierModal : création réussie — fichier ouvert automatiquement, notice de succès, modale fermée", async () => {
  const { app, host } = createHost(null);
  const modal = openModal(app, host);
  const opened = [];
  app.workspace.getLeaf = () => ({ async openFile(f) { opened.push(f); } });
  let closed = false;
  modal.close = () => { closed = true; };

  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Nouveau courrier test");

  await withNotices(async (notices) => {
    await modal.submit();
    assert.ok(notices.some((m) => /créé/.test(m)));
  });

  assert.equal(opened.length, 1);
  assert.equal(opened[0].path, "Nouveau courrier test.md");
  assert.equal(closed, true, "la modale doit se fermer après une création réussie");
});

test("NewCourrierModal : erreur d'écriture — notice d'erreur affichée, modale NON fermée", async () => {
  const { app, host } = createHost(null);
  app.vault.create = async () => {
    throw new Error("Disque plein (simulation)");
  };
  const modal = openModal(app, host);
  let closed = false;
  modal.close = () => { closed = true; };

  findSetting(modal, "Titre ou nom du fichier").controls[0].change("Test échec");

  await withNotices(async (notices) => {
    await modal.submit();
    assert.ok(notices.some((m) => /Disque plein/.test(m)));
  });

  assert.equal(closed, false, "la modale doit rester ouverte après un échec d'écriture");
  assert.match(modal.errorEl.text, /Disque plein/, "le message d'erreur doit être affiché dans la modale");
});

// --- panneau actualisé après création (Lot 7) ---

test("NewCourrierModal : ouvrir le fichier créé déclenche 'file-open', dont le panneau Courrier (Lot 7) est déjà abonné", async () => {
  const { CourrierPanelView } = await import(modulePath("src/views/courrier-panel-view.js"));
  const { createFakeEventBus } = await import("./helpers/fake-event-bus.js");
  const { textsOf } = await import("./helpers/fake-dom.js");

  const workspaceBus = createFakeEventBus();
  const metadataBus = createFakeEventBus();
  let active = null;
  const { app: vaultApp } = createFakeVault([]);
  const app = {
    ...vaultApp,
    workspace: {
      getActiveFile: () => active,
      on: (event, cb) => workspaceBus.on(event, cb),
      getLeaf: () => ({
        async openFile(f) {
          active = f;
          await workspaceBus.trigger("file-open");
        },
      }),
    },
    metadataCache: {
      ...vaultApp.metadataCache,
      on: (event, cb) => metadataBus.on(event, cb),
    },
  };

  const panelContentEl = new FakeElement();
  const panelHost = { settings: { chrono: {} }, async saveSettings() {} };
  const panel = new CourrierPanelView({ app, contentEl: panelContentEl }, panelHost);
  await panel.onOpen();
  assert.ok(textsOf(panelContentEl).some((t) => /Ouvrez un courrier/.test(t)));

  const modal = openModal(app, { settings: { chrono: {} }, async saveSettings() {} });
  findSetting(modal, "Objet").controls[0].change("Objet créé depuis la modale");
  await modal.submit();

  assert.ok(textsOf(panelContentEl).includes("Objet créé depuis la modale"), "le panneau doit refléter le nouveau courrier sans code de couplage explicite");
});

// --- export DOCX / impression / panneau toujours fonctionnels (non-régression) ---

test("exportCourrierDocx et printCourrier restent utilisables après ce lot", async () => {
  const { exportCourrierDocx } = await import(modulePath("src/export/docx-export.js"));
  const { checkPrintAvailability } = await import(modulePath("src/export/print-view.js"));
  const { DEFAULT_SETTINGS } = await import(modulePath("src/types.js"));

  const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, DEFAULT_SETTINGS, file);
  assert.equal(result.success, true);
  assert.ok(typeof checkPrintAvailability().available === "boolean");
});
