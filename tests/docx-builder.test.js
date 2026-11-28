import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { buildDocxBuffer, buildBodyParagraphBlocks } = await import(modulePath("src/export/docx-builder.js"));
const { TEMPLATES } = await import(modulePath("src/constants.js"));
const { LETTER_PROFILES } = await import(modulePath("src/services/letter-profiles.js"));
const { FR_ZONED_LAYOUT, US_FULL_BLOCK_LAYOUT, DIN5008_FORM_B_LAYOUT, TR_OFFICIAL_LAYOUT } = await import(modulePath("src/services/letter-layouts.js"));
const { mmToTwips, resolvePageGeometry } = await import(modulePath("src/export/layout-geometry.js"));
const { readMiniZip } = await import("./helpers/read-minizip.js");
const { assertWellFormedXml } = await import("./helpers/check-xml.js");

const REQUIRED_ENTRIES = ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/numbering.xml", "word/_rels/document.xml.rels"];

/** Données minimales valides pour un gabarit non-note (administratif par
 * défaut) — tous les champs texte de `DocxBuildData`, sans image. */
function baseData(overrides = {}) {
  return {
    locale: "fr-FR",
    profile: LETTER_PROFILES["fr-FR"],
    placeDateLine: "Fait à Ville, le 2 août 2026",
    layout: FR_ZONED_LAYOUT,
    style: TEMPLATES.administratif.style,
    bodyRaw: "Madame, Monsieur,\n\nVeuillez trouver ci-joint ma demande.\n\nCordialement.",
    expediteur: "Camille Autrice\n12 rue des Lilas",
    destinataire: "Monsieur le Maire\nMairie de Ville",
    lieu: "Ville",
    dateStr: "le 2 août 2026",
    objet: "Demande de subvention",
    ref: "2026-001",
    pj: "",
    suiviPar: "",
    sousCouvert: "",
    modeEnvoi: "",
    mentions: "",
    signature: "Camille Autrice",
    titreNote: "NOTE DE SERVICE",
    de: "",
    a: "",
    signatureImage: null,
    headerImage: null,
    fontFamily: "Garamond",
    fontSize: "22",
    marginDxa: "1417",
    ...overrides,
  };
}

function decode(entries, name) {
  const entry = entries.find((e) => e.name === name);
  assert.ok(entry, `entrée "${name}" absente de l'archive`);
  return new TextDecoder().decode(entry.data);
}

// --- génération d'un DOCX valide + fichiers obligatoires ---

test("buildDocxBuffer : génère une archive ZIP structurellement valide", () => {
  const buffer = buildDocxBuffer(baseData());
  const entries = readMiniZip(buffer);
  assert.ok(entries.length >= 5);
});

test("buildDocxBuffer : contient tous les fichiers obligatoires du package OOXML", () => {
  const entries = readMiniZip(buildDocxBuffer(baseData()));
  const names = entries.map((e) => e.name);
  for (const required of REQUIRED_ENTRIES) {
    assert.ok(names.includes(required), `fichier obligatoire manquant : ${required}`);
  }
});

test("buildDocxBuffer : word/document.xml est bien formé (balises équilibrées)", () => {
  const entries = readMiniZip(buildDocxBuffer(baseData()));
  const documentXml = decode(entries, "word/document.xml");
  assert.doesNotThrow(() => assertWellFormedXml(documentXml, "word/document.xml"));
});

test("buildDocxBuffer : [Content_Types].xml, _rels/.rels et numbering.xml sont bien formés", () => {
  const entries = readMiniZip(buildDocxBuffer(baseData()));
  assert.doesNotThrow(() => assertWellFormedXml(decode(entries, "[Content_Types].xml")));
  assert.doesNotThrow(() => assertWellFormedXml(decode(entries, "_rels/.rels")));
  assert.doesNotThrow(() => assertWellFormedXml(decode(entries, "word/numbering.xml")));
  assert.doesNotThrow(() => assertWellFormedXml(decode(entries, "word/_rels/document.xml.rels")));
});

// --- rendu des paragraphes ---

test("buildBodyParagraphBlocks : découpe sur les lignes vides, blocs vides filtrés", () => {
  assert.deepEqual(
    buildBodyParagraphBlocks("Premier paragraphe.\n\nDeuxième paragraphe.\n\n\nTroisième."),
    ["Premier paragraphe.", "Deuxième paragraphe.", "Troisième."]
  );
});

test("buildDocxBuffer : chaque paragraphe du corps produit un <w:p> distinct dans document.xml", () => {
  const data = baseData({ bodyRaw: "Alpha.\n\nBeta.\n\nGamma." });
  const entries = readMiniZip(buildDocxBuffer(data));
  const documentXml = decode(entries, "word/document.xml");
  for (const word of ["Alpha", "Beta", "Gamma"]) {
    assert.ok(documentXml.includes(`<w:t xml:space="preserve">${word}.</w:t>`), `paragraphe "${word}" absent`);
  }
});

test("buildDocxBuffer : un titre Markdown (#) devient un paragraphe en gras, taille réduite", () => {
  const data = baseData({ bodyRaw: "# Titre principal\n\nCorps normal." });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes('<w:t xml:space="preserve">Titre principal</w:t>'));
  assert.ok(documentXml.includes('<w:sz w:val="30"/>'), "taille de police du titre h1 (32 - 1*2 = 30)");
});

test("buildDocxBuffer : une liste à puces devient des paragraphes ListParagraph numId=1", () => {
  const data = baseData({ bodyRaw: "- premier point\n- second point" });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes('<w:numId w:val="1"/>'));
  assert.ok(documentXml.includes('<w:t xml:space="preserve">premier point</w:t>'));
});

test("buildDocxBuffer : une liste numérotée devient des paragraphes ListParagraph numId=2", () => {
  const data = baseData({ bodyRaw: "1. premier\n2. second" });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes('<w:numId w:val="2"/>'));
});

test("buildDocxBuffer : une citation (>) produit une bordure gauche", () => {
  const data = baseData({ bodyRaw: "> Une citation importante." });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes("<w:pBdr>"));
  assert.ok(documentXml.includes('<w:t xml:space="preserve">Une citation importante.</w:t>'));
});

// --- alignement et espacements ---

test("buildDocxBuffer : gabarit 'both' (justifié) produit w:jc val=both pour le corps", () => {
  const data = baseData({ style: TEMPLATES.administratif.style, bodyRaw: "Paragraphe." });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes('<w:jc w:val="both"/>'));
});

test("buildDocxBuffer : gabarit note ('left') produit w:jc val=left pour le corps, pas 'both'", () => {
  const data = baseData({ style: TEMPLATES.note.style, bodyRaw: "Paragraphe.", titreNote: "NOTE", de: "Service A", a: "Service B" });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes('<w:jc w:val="left"/>'));
});

test("buildDocxBuffer : alinéa (première ligne) appliqué seulement si style.alinea est vrai", () => {
  const withAlinea = decode(readMiniZip(buildDocxBuffer(baseData({ style: TEMPLATES.administratif.style }))), "word/document.xml");
  const withoutAlinea = decode(readMiniZip(buildDocxBuffer(baseData({ style: TEMPLATES.commercial.style }))), "word/document.xml");
  assert.ok(withAlinea.includes('<w:ind w:firstLine="567"/>'), "administratif a alinea:true");
  assert.ok(!withoutAlinea.includes('<w:ind w:firstLine="567"/>'), "commercial a alinea:false");
});

test("buildDocxBuffer : espacement de ligne (w:line) reflète style.lineSpacing", () => {
  const documentXml = decode(readMiniZip(buildDocxBuffer(baseData())), "word/document.xml");
  assert.ok(documentXml.includes(`w:line="${TEMPLATES.administratif.style.lineSpacing}"`));
});

test("buildDocxBuffer : marges de page reflètent settings.marginDxa", () => {
  const documentXml = decode(readMiniZip(buildDocxBuffer(baseData({ marginDxa: "1200" }))), "word/document.xml");
  assert.ok(documentXml.includes('<w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200"'));
});

test("buildDocxBuffer : géométrie zonée française utilise une table sans bordure et les dimensions du profil", () => {
  const documentXml = decode(readMiniZip(buildDocxBuffer(baseData())), "word/document.xml");
  assert.ok(documentXml.includes('<w:pgSz w:w="11906" w:h="16838"/>'));
  assert.ok(documentXml.includes('<w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"'));
  assert.ok(documentXml.includes("<w:tblBorders>"));
  assert.ok(documentXml.includes('<w:top w:val="nil"/>'));
  assert.ok(documentXml.includes(`<w:gridCol w:w="${mmToTwips(80)}"/>`));
  assert.ok(documentXml.includes(`<w:gridCol w:w="${mmToTwips(76)}"/>`));
  assert.ok(!documentXml.includes('w:left="5386"'));
  assert.ok(documentXml.includes('w:before="1701"'), "écart vertical destinataire de 30 mm");
  assert.ok(documentXml.includes('w:before="567"'), "écart vertical date/signature de 10 mm");
  assert.ok(documentXml.includes('<w:jc w:val="right"/>'));
});

test("buildDocxBuffer : le layout US utilise Letter et l'ordre full block", () => {
  const data = baseData({ layout: US_FULL_BLOCK_LAYOUT, profile: LETTER_PROFILES["en-US"], locale: "en-US", expediteur: "Sender", destinataire: "Recipient", placeDateLine: "New York, August 30, 2026", objet: "Request", signature: "Signature", bodyRaw: "Corps" });
  const xml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(xml.includes('<w:pgSz w:w="12240" w:h="15840"/>'));
  assert.ok(xml.includes('<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"'));
  assert.ok(!xml.includes("<w:tbl>"));
  assert.ok(xml.indexOf("Sender") < xml.indexOf("New York"));
  assert.ok(xml.indexOf("New York") < xml.indexOf("Recipient"));
  assert.ok(xml.indexOf("Recipient") < xml.indexOf("Request"));
  assert.ok(xml.indexOf("Request") < xml.indexOf("Corps"));
  assert.ok(xml.indexOf("Corps") < xml.indexOf("Signature"));
  assert.ok(!xml.includes('w:firstLine="567"'));
});

test("buildDocxBuffer : DIN 5008 positionne les zones depuis le profil", () => {
  const data = baseData({ layout: DIN5008_FORM_B_LAYOUT, profile: LETTER_PROFILES["de-DE"], locale: "de-DE", expediteur: "John Smith", destinataire: "Max Mustermann", objet: "International layout test", ref: "ABC-12", pj: "dokument.pdf", signature: "Max" });
  const xml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  const pageGeometry = resolvePageGeometry(DIN5008_FORM_B_LAYOUT, data.marginDxa);
  assert.doesNotMatch(xml, /<w:tblpPr/);
  assert.ok(xml.includes('<w:tblLayout w:type="fixed"/>'));
  assert.ok(xml.includes(`w:gridCol w:w="${mmToTwips(DIN5008_FORM_B_LAYOUT.addressField.widthMm)}"`));
  assert.ok(xml.includes(`w:gridCol w:w="${mmToTwips(DIN5008_FORM_B_LAYOUT.informationBlock.leftMm - DIN5008_FORM_B_LAYOUT.addressField.leftMm - DIN5008_FORM_B_LAYOUT.addressField.widthMm)}"`));
  assert.ok(xml.includes(`w:gridCol w:w="${mmToTwips(DIN5008_FORM_B_LAYOUT.informationBlock.widthMm)}"`));
  assert.ok(xml.includes(`w:val="${mmToTwips(DIN5008_FORM_B_LAYOUT.addressField.topMm - pageGeometry.topMm)}" w:hRule="atLeast"`));
  assert.ok(xml.includes(`w:val="${mmToTwips(DIN5008_FORM_B_LAYOUT.addressField.heightMm)}" w:hRule="atLeast"`));
  assert.ok(xml.includes(`w:before="${mmToTwips(DIN5008_FORM_B_LAYOUT.addressField.addressStartTopMm - DIN5008_FORM_B_LAYOUT.addressField.topMm)}"`));
  assert.ok(xml.includes(`w:before="${mmToTwips(DIN5008_FORM_B_LAYOUT.informationBlock.topMm - DIN5008_FORM_B_LAYOUT.addressField.topMm)}"`));
  assert.ok(xml.includes("Zeichen:"));
  assert.ok(xml.includes("Anlagen:"));
  assert.ok(xml.includes("International layout test"));
  assert.ok(!xml.includes("Betreff:"));
  assert.ok(!xml.includes('w:left="5386"'));
  assert.ok(xml.indexOf("</w:tbl>") < xml.indexOf("International layout test"));
  assert.ok(xml.indexOf("John Smith") < xml.indexOf("Max Mustermann"));
});

test("buildDocxBuffer : le layout turc officiel applique police, métadonnées, corps et pied", () => {
  const data = baseData({ layout: TR_OFFICIAL_LAYOUT, profile: LETTER_PROFILES["tr-TR"], locale: "tr-TR", expediteur: "Belediye Başkanlığı\nCumhuriyet Caddesi 1\n06000 Ankara", destinataire: "Sayın Mehmet Yılmaz", objet: "Başvuru", ref: "2026-003", placeDateLine: "Ankara, 30 Ağustos 2026", bodyRaw: "Başvurunuz incelenmiştir.\n\nİkinci paragraf kontrol amacıyla eklenmiştir.", signature: "Halim Yalçın" });
  const xml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(xml.includes('w:ascii="Times New Roman"'));
  assert.ok(xml.includes('<w:sz w:val="24"/>'));
  assert.ok(xml.includes("Sayı: 2026-003"));
  assert.ok(xml.includes("Konu:"));
  assert.ok(xml.includes('w:jc w:val="center"'));
  assert.ok(xml.includes(`w:firstLine="${mmToTwips(12.5)}"`));
  assert.ok(xml.includes('w:after="0"'));
  assert.ok(xml.includes("Cumhuriyet Caddesi 1"));
  assert.ok(xml.includes("06000 Ankara"));
  const footerBorder = '<w:pBdr><w:top w:val="single" w:sz="4" w:space="1"/></w:pBdr></w:pPr></w:p>';
  assert.ok(xml.includes(footerBorder));
  assert.doesNotMatch(xml, /<w:pBdr><w:top[^>]*\/><\/w:pPr>/);
  assert.ok(xml.indexOf("Halim Yalçın") < xml.indexOf("Cumhuriyet Caddesi 1"));
});

// --- caractères français et UTF-8 ---

test("buildDocxBuffer : accents et ponctuation française préservés dans document.xml", () => {
  const data = baseData({ objet: "Réclamation à propos d'une créance impayée", bodyRaw: "Voici l'énoncé complet : à, é, è, ê, ç, œ, «guillemets»." });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes("Réclamation à propos"));
  assert.ok(documentXml.includes("à, é, è, ê, ç, œ"));
});

test("buildDocxBuffer : caractères XML réservés dans le corps sont échappés", () => {
  const data = baseData({ bodyRaw: "Montant < 100 & > 50 avec des \"guillemets\" et une apostrophe'." });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.doesNotThrow(() => assertWellFormedXml(documentXml));
  assert.ok(documentXml.includes("&lt;"));
  assert.ok(documentXml.includes("&amp;"));
  assert.ok(documentXml.includes("&gt;"));
});

test("buildDocxBuffer : utilise les libellés et la date du profil en-US", () => {
  const data = baseData({
    locale: "en-US",
    profile: LETTER_PROFILES["en-US"],
    placeDateLine: "New York, August 30, 2026",
    objet: "Request",
    ref: "ABC-12",
    pj: "document.pdf",
    suiviPar: "Jane Doe",
    bodyRaw: "Re: John's request?",
  });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes("Re: "));
  assert.ok(documentXml.includes("Request"));
  assert.ok(documentXml.includes("Ref: "));
  assert.ok(documentXml.includes("ABC-12"));
  assert.ok(documentXml.includes("Enclosures: "));
  assert.ok(documentXml.includes("document.pdf"));
  assert.ok(documentXml.includes("Contact: Jane Doe"));
  assert.ok(documentXml.includes("New York, August 30, 2026"));
  assert.ok(documentXml.includes("John&apos;s request?"));
  assert.ok(!documentXml.includes("John’s request?"));
});

test("buildDocxBuffer : le profil allemand supprime le préfixe de sujet français", () => {
  const data = baseData({
    locale: "de-DE",
    profile: LETTER_PROFILES["de-DE"],
    placeDateLine: "Berlin, 30. August 2026",
    objet: "Antrag",
    ref: "ABC-12",
    pj: "dokument.pdf",
    suiviPar: "Max Mustermann",
  });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes("Antrag"));
  assert.ok(!documentXml.includes("Betreff:"));
  assert.ok(documentXml.includes("Zeichen: "));
  assert.ok(documentXml.includes("Anlagen: "));
  assert.ok(documentXml.includes("Kontakt: Max Mustermann"));
  assert.ok(documentXml.includes("Berlin, 30. August 2026"));
});

test("buildDocxBuffer : une note utilise les labels du profil", () => {
  const data = baseData({
    locale: "en-US",
    profile: LETTER_PROFILES["en-US"],
    style: TEMPLATES.note.style,
    placeDateLine: "New York, August 30, 2026",
    de: "Service A",
    a: "Service B",
    objet: "Request",
  });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  for (const label of ["FROM:", "TO:", "DATE:", "SUBJECT:"]) {
    assert.ok(documentXml.includes(label), `label ${label} absent`);
  }
});

// --- document avec et sans image ---

test("buildDocxBuffer : sans image, aucun fichier media dans l'archive", () => {
  const entries = readMiniZip(buildDocxBuffer(baseData()));
  assert.equal(entries.filter((e) => e.name.startsWith("word/media/")).length, 0);
});

test("buildDocxBuffer : avec image de signature, le fichier media et sa relation sont ajoutés", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const data = baseData({ signatureImage: { data: png, ext: "png" } });
  const entries = readMiniZip(buildDocxBuffer(data));

  const media = entries.find((e) => e.name === "word/media/signature.png");
  assert.ok(media, "fichier media de signature absent");
  assert.deepEqual(Array.from(media.data), Array.from(png));

  const docRels = decode(entries, "word/_rels/document.xml.rels");
  assert.ok(docRels.includes('Id="rIdSigImage"'));

  const documentXml = decode(entries, "word/document.xml");
  assert.ok(documentXml.includes('r:embed="rIdSigImage"'));
});

test("buildDocxBuffer : avec image d'en-tête JPEG, extension .jpg utilisée pour le nom de fichier media", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const data = baseData({ headerImage: { data: jpeg, ext: "jpeg" } });
  const entries = readMiniZip(buildDocxBuffer(data));

  assert.ok(entries.some((e) => e.name === "word/media/header.jpg"));
  const docRels = decode(entries, "word/_rels/document.xml.rels");
  assert.ok(docRels.includes('Target="media/header.jpg"'));
});

test("buildDocxBuffer : signature et en-tête peuvent coexister, chacun avec sa propre relation", () => {
  const png = { data: new Uint8Array([1, 2, 3]), ext: "png" };
  const jpeg = { data: new Uint8Array([4, 5, 6]), ext: "jpeg" };
  const entries = readMiniZip(buildDocxBuffer(baseData({ signatureImage: png, headerImage: jpeg })));

  assert.ok(entries.some((e) => e.name === "word/media/signature.png"));
  assert.ok(entries.some((e) => e.name === "word/media/header.jpg"));
});

test("buildDocxBuffer : gabarit note affiche DE/À/DATE/OBJET plutôt que expéditeur/destinataire", () => {
  const data = baseData({ style: TEMPLATES.note.style, titreNote: "NOTE DE SERVICE", de: "L'Adjoint au Maire", a: "Chefs de service", objet: "Fermeture estivale" });
  const documentXml = decode(readMiniZip(buildDocxBuffer(data)), "word/document.xml");
  assert.ok(documentXml.includes("NOTE DE SERVICE"));
  assert.ok(documentXml.includes("DE : "));
  assert.ok(documentXml.includes("À : "));
  assert.ok(documentXml.includes("L&apos;Adjoint au Maire"), "l'apostrophe du champ 'de' doit être échappée en &apos;");
  assert.doesNotThrow(() => assertWellFormedXml(documentXml));
});

// --- stabilité pour les mêmes données ---

test("buildDocxBuffer : résultat identique octet pour octet pour les mêmes données (déterministe)", () => {
  const data = baseData({ objet: "Test de stabilité", bodyRaw: "Corps stable.\n\nDeuxième paragraphe." });
  const first = new Uint8Array(buildDocxBuffer(data));
  const second = new Uint8Array(buildDocxBuffer(baseData({ objet: "Test de stabilité", bodyRaw: "Corps stable.\n\nDeuxième paragraphe." })));
  assert.deepEqual(Array.from(first), Array.from(second));
});

// --- absence d'API Obsidian/Electron/Node dans le moteur ---

test("docx-builder.ts : le module source ne référence aucune API Obsidian, Electron ou Node", async () => {
  const { readFile } = await import("node:fs/promises");
  // Toujours le vrai fichier source .ts à la racine du projet, jamais un
  // artefact compilé — indépendant du mode (compilé/.test-dist ou direct).
  const sourcePath = new URL(isCompiledTest ? "../../src/export/docx-builder.ts" : "../src/export/docx-builder.ts", import.meta.url);
  const source = await readFile(sourcePath, "utf8");

  assert.ok(!/from\s+["']obsidian["']/.test(source), "aucun import depuis le module obsidian");
  assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source), "aucun require('electron')");
  assert.ok(!/\bBrowserWindow\b/.test(source), "aucune référence à BrowserWindow");
  assert.ok(!/\.remote\b/.test(source), "aucune référence à electron.remote");
  assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source), "aucun accès fs direct");
  assert.ok(!/child_process/.test(source), "aucune référence à child_process");
});

test("Markdown DOCX : styles combinés, échappements, listes, citation et sauts", () => {
  const bodyRaw = [
    String.raw`*italique* _penché_ **gras** __marqué__ ***double*** ___mixte___ ~~barré~~ fichier_test_v2 \_littéral\_ \*étoile\* <angle>.`,
    "Nouvelle ligne.",
    "",
    "+ _puce_",
    "",
    "1) **premier**",
    "",
    ">_citation_",
    "> suite",
  ].join("\r\n");
  const xml = decode(readMiniZip(buildDocxBuffer(baseData({ bodyRaw }))), "word/document.xml");
  const styled = (marker, styles) => {
    const run = xml.split("<w:r>").find(part => part.includes(`">${marker}</w:t>`));
    assert.ok(run, marker);
    for (const style of ["b", "i", "strike"]) assert.equal(run.includes(`<w:${style}/>`), styles.includes(style), marker);
  };
  for (const word of ["italique", "penché", "puce", "citation"]) styled(word, ["i"]);
  for (const word of ["gras", "marqué", "premier"]) styled(word, ["b"]);
  for (const word of ["double", "mixte"]) styled(word, ["b", "i"]);
  styled("barré", ["strike"]);
  assert.match(xml, /fichier_test_v2 _littéral_ \*étoile\* &lt;angle&gt;\.<\/w:t><\/w:r><w:r><w:br\/><\/w:r>/u);
  assert.match(xml, /<w:numId w:val="1"\/>/u);
  assert.match(xml, /<w:numId w:val="2"\/>/u);
  assert.match(xml, /<w:pBdr>/u);
});

test("l’identité du dossier figure en texte littéral dans l’en-tête Word de la lettre", () => {
  const identity = "Ariane & Noé · Sel <brume> {page} **";
  const entries = readMiniZip(buildDocxBuffer(baseData({ identityHeader: identity })));
  const header = decode(entries, "word/header1.xml");
  assertWellFormedXml(header, "word/header1.xml");
  assert.match(header, /Ariane &amp; Noé · Sel &lt;brume&gt; \{page\} \*\*/u);
  const document = decode(entries, "word/document.xml");
  assert.match(document, /<w:headerReference[^>]*r:id="rIdPacketHeader"/u);
  assert.doesNotMatch(document, /Sel &lt;brume&gt;/u);
  assert.match(decode(entries, "[Content_Types].xml"), /word\/header1\.xml/u);
  assert.match(decode(entries, "word/_rels/document.xml.rels"), /relationships\/header" Target="header1\.xml"/u);
});
