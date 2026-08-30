import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { exportCourrierDocx, prepareExportData, loadDocxImage } = await import(modulePath("src/export/docx-export.js"));
const { buildDocxBuffer } = await import(modulePath("src/export/docx-builder.js"));
const { DEFAULT_SETTINGS } = await import(modulePath("src/types.js"));
const { LETTER_PROFILES } = await import(modulePath("src/services/letter-profiles.js"));
const { FR_ZONED_LAYOUT } = await import(modulePath("src/services/letter-layouts.js"));
const { createFakeVault, TFile, TFolder } = await import("./helpers/fake-vault.js");
const { readMiniZip } = await import("./helpers/read-minizip.js");

function settings(overrides = {}) {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

function letterFile(path, frontmatterYaml, body) {
  return new TFile(path, `---\n${frontmatterYaml}---\n\n${body}`);
}

function withNotices(fn) {
  const notices = [];
  const previous = Notice.onCreate;
  Notice.onCreate = (m) => notices.push(m);
  return Promise.resolve(fn(notices)).finally(() => {
    Notice.onCreate = previous;
  });
}

function decode(entries, name) {
  const entry = entries.find((e) => e.name === name);
  return entry ? new TextDecoder().decode(entry.data) : null;
}

// --- export d'un courrier valide, appel correct de buildDocxBuffer, message de réussite ---

test("exportCourrierDocx : exporte un courrier valide et écrit le .docx dans le même dossier", async () => {
  const folder = new TFolder("Courrier", []);
  const file = letterFile("Courrier/Demande.md", "modele: administratif\nobjet: Demande de subvention\n", "Corps du courrier.");
  const { app } = createFakeVault([folder, file]);

  await withNotices(async (notices) => {
    const result = await exportCourrierDocx(app, settings(), file);

    assert.equal(result.success, true);
    assert.equal(result.path, "Courrier/Demande.docx");
    const written = app.vault.getAbstractFileByPath("Courrier/Demande.docx");
    assert.ok(written, "le fichier .docx doit exister dans le coffre après export");

    const entries = readMiniZip(written.binaryContent);
    const documentXml = decode(entries, "word/document.xml");
    assert.ok(documentXml.includes("Corps du courrier"));

    assert.ok(notices.some((m) => m.includes("Courrier/Demande.docx")), "message de réussite avec le chemin produit");
  });
});

test("exportCourrierDocx : le document produit reflète bien les champs de la frontmatter (buildDocxBuffer appelé avec les bonnes données)", async () => {
  const file = letterFile(
    "Demande.md",
    "modele: administratif\nobjet: Objet particulier au test\nref: 2026-042\ndestinataire: Monsieur le Maire\nlieu: Lyon\n",
    "Corps unique et identifiable."
  );
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, settings(), file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);
  const documentXml = decode(entries, "word/document.xml");

  assert.ok(documentXml.includes("Objet particulier au test"));
  assert.ok(documentXml.includes("2026-042"));
  assert.ok(documentXml.includes("Monsieur le Maire"));
  assert.ok(documentXml.includes("Fait à Lyon"));
  assert.ok(documentXml.includes("Corps unique et identifiable"));
});

test("prepareExportData : locale absente conserve le profil français et la ligne lieu/date historique", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nlieu: Volvic\ndate: 30 août 2026\n", "Corps.");
  const { app } = createFakeVault([file]);
  const data = await prepareExportData(app, settings(), file);
  assert.equal(data.locale, "fr-FR");
  assert.equal(data.profile.locale, "fr-FR");
  assert.equal(data.dateStr, "30 août 2026");
  assert.equal(data.placeDateLine, "Fait à Volvic, le 30 août 2026");
});

test("exportCourrierDocx : utilise réellement les libellés et la date du profil en-US", async () => {
  const file = letterFile(
    "Demande.md",
    "modele: commercial\nlocale: en-US\nobjet: Request\nref: ABC-12\npj: document.pdf\nsuivi_par: Jane Doe\nlieu: New York\ndate: August 30, 2026\n",
    "Re: John's request?"
  );
  const { app } = createFakeVault([file]);
  const result = await exportCourrierDocx(app, settings(), file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const documentXml = decode(readMiniZip(written.binaryContent), "word/document.xml");
  assert.ok(documentXml.includes("Re: "));
  assert.ok(documentXml.includes("Ref: "));
  assert.ok(documentXml.includes("Enclosures: "));
  assert.ok(documentXml.includes("Contact: Jane Doe"));
  assert.ok(documentXml.includes("New York, August 30, 2026"));
  assert.ok(documentXml.includes("John&apos;s request?"));
  assert.ok(!documentXml.includes("Objet :"));
});

// --- pièces jointes (Lot 14C) : fm.pj en liste ---

test("exportCourrierDocx : fm.pj en liste (Lot 14C) affiché par noms de fichier dans le document", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj:\n  - Roman1/Édition/Synopsis.md\n  - Roman1/Sortie/Manuscrit.docx\n", "Corps.");
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, settings(), file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);
  const documentXml = decode(entries, "word/document.xml");

  assert.ok(documentXml.includes("Synopsis.md"));
  assert.ok(documentXml.includes("Manuscrit.docx"));
});

test("exportCourrierDocx : ancien fm.pj en chaîne unique toujours affiché (compatibilité)", async () => {
  const file = letterFile("Demande.md", "modele: commercial\nobjet: Test\npj: Ressources/vieux-document.pdf\n", "Corps.");
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, settings(), file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);
  const documentXml = decode(entries, "word/document.xml");

  assert.ok(documentXml.includes("vieux-document.pdf"));
});

// --- expéditeur par défaut (réglages, Lot 13) ---

test("exportCourrierDocx : utilise l'expéditeur des réglages si le courrier n'en précise pas (Lot 13)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const s = settings({ expediteurNom: "Mairie de Ville", expediteurAdresse: "1 place de la Mairie", expediteurCodePostal: "69000", expediteurVille: "Lyon" });

  const result = await exportCourrierDocx(app, s, file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);
  const documentXml = decode(entries, "word/document.xml");

  assert.ok(documentXml.includes("Mairie de Ville"));
  assert.ok(documentXml.includes("1 place de la Mairie"));
  assert.ok(documentXml.includes("69000 Lyon"));
});

test("exportCourrierDocx : un expéditeur déjà présent dans le courrier n'est jamais écrasé par les réglages", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nexpediteur: Jean Dupont\nAutre adresse\n", "Corps.");
  const { app } = createFakeVault([file]);
  const s = settings({ expediteurNom: "Mairie de Ville" });

  const result = await exportCourrierDocx(app, s, file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);
  const documentXml = decode(entries, "word/document.xml");

  assert.ok(documentXml.includes("Jean Dupont"));
  assert.ok(!documentXml.includes("Mairie de Ville"));
});

test("exportCourrierDocx : le lieu des réglages (lieu de signature) sert de repli si le courrier ne précise pas 'lieu'", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const s = settings({ expediteurLieuSignature: "Hôtel de Ville de Lyon" });

  const result = await exportCourrierDocx(app, s, file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);
  const documentXml = decode(entries, "word/document.xml");

  assert.ok(documentXml.includes("Fait à Hôtel de Ville de Lyon"));
});

// --- validation appelée avant toute écriture ---

test("exportCourrierDocx : validation avant écriture — champ requis manquant bloque l'export sans rien écrire", async () => {
  const file = letterFile("Demande.md", "modele: administratif\n", "Corps.");
  const { app } = createFakeVault([file]);

  await withNotices(async (notices) => {
    const result = await exportCourrierDocx(app, settings(), file);

    assert.equal(result.success, false);
    assert.match(result.message, /Objet/);
    assert.equal(app.vault.getAbstractFileByPath("Demande.docx"), null, "aucun fichier ne doit avoir été créé");
    assert.ok(notices.some((m) => /manquant/.test(m)));
  });
});

test("exportCourrierDocx : gabarit note — 'à' manquant bloque également l'export", async () => {
  const file = letterFile("Note.md", "modele: note\nobjet: Fermeture estivale\n", "Corps.");
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, settings(), file);

  assert.equal(result.success, false);
  assert.match(result.message, /À/);
  assert.equal(app.vault.getAbstractFileByPath("Note.docx"), null);
});

// --- nom de fichier / chemin ---

test("exportCourrierDocx : nom de fichier basé sur le basename du courrier", async () => {
  const file = letterFile("Dossier/Ma Demande Spéciale.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([new TFolder("Dossier", []), file]);

  const result = await exportCourrierDocx(app, settings(), file);
  assert.equal(result.path, "Dossier/Ma Demande Spéciale.docx");
});

test("exportCourrierDocx : fichier .docx déjà existant — comportement non destructeur (suffixe, jamais d'écrasement)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps version 2.");
  const existingExport = new TFile("Demande.docx", "");
  existingExport.binaryContent = new Uint8Array([0xde, 0xad, 0xbe, 0xef]); // simule un export précédent
  const { app } = createFakeVault([file, existingExport]);

  const result = await exportCourrierDocx(app, settings(), file);

  assert.equal(result.success, true);
  assert.equal(result.path, "Demande-1.docx", "un nouveau nom est choisi plutôt que d'écraser l'export précédent");
  // L'ancien export n'a pas été touché.
  assert.deepEqual(Array.from(existingExport.binaryContent), [0xde, 0xad, 0xbe, 0xef]);
});

// --- document avec et sans image ---

test("exportCourrierDocx : sans image de signature ni d'en-tête, export réussi sans fichier media", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, settings(), file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);

  assert.equal(entries.filter((e) => e.name.startsWith("word/media/")).length, 0);
});

test("exportCourrierDocx : avec une image de signature valide, le fichier media est intégré", async () => {
  const sigFile = new TFile("Ressources/signature.png", "");
  sigFile.binaryContent = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsignature_image: Ressources/signature.png\n", "Corps.");
  const { app } = createFakeVault([sigFile, file]);

  const result = await exportCourrierDocx(app, settings(), file);
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);

  const media = entries.find((e) => e.name === "word/media/signature.png");
  assert.ok(media, "le fichier media de signature doit être présent");
  assert.deepEqual(Array.from(media.data), [0x89, 0x50, 0x4e, 0x47]);
});

// --- erreur de lecture d'image (résilience) ---

test("exportCourrierDocx : image de signature illisible — export réussi quand même, image simplement omise", async () => {
  const sigFile = new TFile("Ressources/signature.png", "");
  sigFile.readBinaryShouldFail = true;
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsignature_image: Ressources/signature.png\n", "Corps.");
  const { app } = createFakeVault([sigFile, file]);

  const result = await exportCourrierDocx(app, settings(), file);

  assert.equal(result.success, true, "une image illisible ne doit jamais faire échouer tout l'export");
  const written = app.vault.getAbstractFileByPath(result.path);
  const entries = readMiniZip(written.binaryContent);
  assert.equal(entries.filter((e) => e.name.startsWith("word/media/")).length, 0);
});

test("loadDocxImage : chemin vers un fichier absent renvoie null sans lever", async () => {
  const { app } = createFakeVault([]);
  const image = await loadDocxImage(app, "Ressources/absent.png");
  assert.equal(image, null);
});

test("loadDocxImage : chemin vide renvoie null immédiatement", async () => {
  const { app } = createFakeVault([]);
  assert.equal(await loadDocxImage(app, ""), null);
});

test("loadDocxImage : chemins dangereux ignorés", async () => {
  const { app } = createFakeVault([]);
  assert.equal(await loadDocxImage(app, "../image.png"), null);
  assert.equal(await loadDocxImage(app, "/tmp/image.png"), null);
});

test("loadDocxImage : chemin normalisable charge l'image", async () => {
  const image = new TFile("Images/signature.png", "");
  image.binaryContent = new Uint8Array([1, 2, 3]);
  const { app } = createFakeVault([image]);
  const loaded = await loadDocxImage(app, "Images//signature.png");
  assert.equal(loaded.ext, "png");
  assert.deepEqual([...loaded.data], [1, 2, 3]);
});

test("exportCourrierDocx : dossier_a_envoyer dangereux bloque toute création", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\ndossier_a_envoyer: ../Escape\n", "Corps.");
  const { app } = createFakeVault([file]);
  const result = await exportCourrierDocx(app, settings(), file);
  assert.equal(result.success, false);
  assert.equal(app.vault.getAbstractFileByPath("../Escape/Demande.docx"), null);
  assert.equal(app.vault.getAbstractFileByPath("Demande.docx"), null);
});

// --- erreur d'écriture ---

test("exportCourrierDocx : échec d'écriture dans le coffre — capturé proprement, message d'erreur clair", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  app.vault.createBinary = async () => {
    throw new Error("Disque plein (simulation de test)");
  };

  await withNotices(async (notices) => {
    const result = await exportCourrierDocx(app, settings(), file);

    assert.equal(result.success, false);
    assert.match(result.message, /Disque plein/);
    assert.ok(notices.some((m) => /Erreur d'export/.test(m)));
  });
});

// --- YAML / corps préservés (Lot 2) ---

test("exportCourrierDocx : ne modifie jamais le fichier source (frontmatter et corps intacts après export)", async () => {
  const originalContent = "---\nmodele: administratif\nobjet: Test\n---\n\nCorps original, jamais touché.\n";
  const file = new TFile("Demande.md", originalContent);
  const { app } = createFakeVault([file]);

  await exportCourrierDocx(app, settings(), file);

  assert.equal(file.content, originalContent, "le fichier .md source doit rester strictement inchangé");
});

// --- prepareExportData : compatibilité gabarit / repli ---

test("prepareExportData : gabarit inconnu retombe sur administratif", async () => {
  const file = letterFile("Demande.md", "modele: inexistant\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);

  const data = await prepareExportData(app, settings(), file);
  assert.equal(data.template.label, "Administratif officiel");
});

test("prepareExportData : résout les layouts selon la locale et le type", async () => {
  const usFile = letterFile("US.md", "modele: commercial\nlocale: en-US\nobjet: Request\n", "Corps.");
  const trFile = letterFile("TR.md", "modele: administratif\nlocale: tr-TR\nobjet: Başvuru\n", "Corps.");
  const deNote = letterFile("Note.md", "modele: note\nlocale: de-DE\nobjet: Information\na: Service\n", "Corps.");
  const { app } = createFakeVault([usFile, trFile, deNote]);
  assert.equal((await prepareExportData(app, settings(), usFile)).profile.locale, "en-US");
  assert.equal((await prepareExportData(app, settings(), usFile)).layout.id, "us-full-block");
  assert.equal((await prepareExportData(app, settings(), trFile)).profile.locale, "tr-TR");
  assert.equal((await prepareExportData(app, settings(), trFile)).layout.id, "tr-official");
  assert.equal((await prepareExportData(app, settings(), deNote)).layout.id, "note");
});

// --- absence d'API Electron/Node/privées dans les modules du Lot 5 ---

test("docx-export.ts / export-path.ts : aucune API Obsidian privée, Electron ou Node", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/export" : "../src/export";
  for (const name of ["docx-export.ts", "export-path.ts"]) {
    const source = await readFile(new URL(`${base}/${name}`, import.meta.url), "utf8");
    assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source), `${name} : aucun require('electron')`);
    assert.ok(!/\bBrowserWindow\b/.test(source), `${name} : aucune référence à BrowserWindow`);
    assert.ok(!/\.remote\b/.test(source), `${name} : aucune référence à electron.remote`);
    assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source), `${name} : aucun accès fs direct`);
    assert.ok(!/child_process/.test(source), `${name} : aucune référence à child_process`);
    // Syntaxe d'appel exigée (parenthèse) plutôt qu'une simple mention
    // textuelle : docx-export.ts documente en commentaire pourquoi
    // `vault.adapter.writeBinary` n'est PAS utilisé — ce texte ne doit pas
    // déclencher un faux positif sur ce scanner.
    assert.ok(!/vault\.adapter\.\w+\(/.test(source), `${name} : aucun appel direct à vault.adapter.*()`);
  }
});

// --- le moteur DOCX reste indépendamment testable (non modifié par ce lot) ---

test("buildDocxBuffer (Lot 4) reste appelable seul, sans app Obsidian, avec les données préparées par ce lot", () => {
  const buffer = buildDocxBuffer({
    locale: "fr-FR",
    profile: LETTER_PROFILES["fr-FR"],
    placeDateLine: "Fait à Ville, le 2 août 2026",
    layout: FR_ZONED_LAYOUT,
    style: { alinea: true, align: "both", lineSpacing: 276, paraSpacingAfter: 0, bodyBlankLine: true },
    bodyRaw: "Corps de test.",
    expediteur: "Expéditeur",
    destinataire: "Destinataire",
    lieu: "Ville",
    dateStr: "le 2 août 2026",
    objet: "Objet",
    ref: "",
    pj: "",
    suiviPar: "",
    sousCouvert: "",
    modeEnvoi: "",
    mentions: "",
    signature: "Signature",
    titreNote: "",
    de: "",
    a: "",
    signatureImage: null,
    headerImage: null,
    fontFamily: "Garamond",
    fontSize: "22",
    marginDxa: "1417",
  });
  assert.ok(buffer.byteLength > 0);
});
