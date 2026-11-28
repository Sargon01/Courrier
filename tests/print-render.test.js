import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { buildPrintHtml } = await import(modulePath("src/export/print-render.js"));
const { TEMPLATES } = await import(modulePath("src/constants.js"));
const { LETTER_PROFILES } = await import(modulePath("src/services/letter-profiles.js"));
const { FR_ZONED_LAYOUT, US_FULL_BLOCK_LAYOUT, DIN5008_FORM_B_LAYOUT, TR_OFFICIAL_LAYOUT } = await import(modulePath("src/services/letter-layouts.js"));

function baseData(overrides = {}) {
  return {
    locale: "fr-FR",
    profile: LETTER_PROFILES["fr-FR"],
    placeDateLine: "Fait à Ville, le 2 août 2026",
    layout: FR_ZONED_LAYOUT,
    marginDxa: "1417",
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
    ...overrides,
  };
}

// --- rendu d'un courrier valide + zones attendues ---

test("buildPrintHtml : rendu d'un courrier valide, toutes les zones attendues présentes", () => {
  const html = buildPrintHtml(baseData());

  assert.ok(html.includes("Camille Autrice"), "expéditeur");
  assert.ok(html.includes("Monsieur le Maire"), "destinataire");
  assert.ok(html.includes("Fait à Ville, le 2 août 2026"), "date/lieu");
  assert.ok(html.includes("Demande de subvention"), "objet");
  assert.ok(html.includes("2026-001"), "référence");
  assert.ok(html.includes("Veuillez trouver ci-joint"), "corps");
  assert.ok(html.includes('class="courrier-print-signature"'), "zone signature");
});

test("buildPrintHtml : le profil en-US fournit les libellés, la date et la typographie du document", () => {
  const html = buildPrintHtml(baseData({
    locale: "en-US",
    profile: LETTER_PROFILES["en-US"],
    placeDateLine: "New York, August 30, 2026",
    objet: "Request",
    ref: "ABC-12",
    pj: "document.pdf",
    suiviPar: "Jane Doe",
    bodyRaw: "Re: John's request?",
  }));
  assert.ok(html.includes("Re:"));
  assert.ok(html.includes("Ref:"));
  assert.ok(html.includes("Enclosures:"));
  assert.ok(html.includes("Contact: Jane Doe"));
  assert.ok(html.includes("New York, August 30, 2026"));
  assert.ok(html.includes("John&#39;s request?"));
  assert.ok(!html.includes("John’s request?"));
});

test("buildPrintHtml : les profils allemand, espagnol et turc fournissent leurs libellés", () => {
  const cases = [
    ["de-DE", "Berlin, 30. August 2026", ["Zeichen:", "Anlagen:", "Kontakt:"]],
    ["es-ES", "Madrid, 30 de agosto de 2026", ["Asunto:", "Ref.:", "Adjuntos:"]],
    ["tr-TR", "İstanbul, 30 Ağustos 2026", ["Konu:", "Sayı:", "Ek:", "İrtibat:"]],
  ];
  for (const [locale, placeDateLine, labels] of cases) {
    const html = buildPrintHtml(baseData({
      locale,
      profile: LETTER_PROFILES[locale],
      placeDateLine,
      objet: "Request",
      ref: "ABC-12",
      pj: "document.pdf",
      suiviPar: "Contact",
    }));
    for (const label of labels) assert.ok(html.includes(label), `${locale}: ${label} absent`);
    assert.ok(html.includes(placeDateLine));
  }
});

test("buildPrintHtml : une note utilise les labels du profil en-US", () => {
  const html = buildPrintHtml(baseData({
    locale: "en-US",
    profile: LETTER_PROFILES["en-US"],
    style: TEMPLATES.note.style,
    placeDateLine: "New York, August 30, 2026",
    de: "Service A",
    a: "Service B",
    objet: "Request",
  }));
  for (const label of ["FROM:", "TO:", "DATE:", "SUBJECT:"]) assert.ok(html.includes(label));
});

test("buildPrintHtml : fragment enraciné dans une seule page imprimable", () => {
  const html = buildPrintHtml(baseData());
  assert.match(html, /^<div class="courrier-print-page"/);
});

// --- gabarit note : DE/À/DATE/OBJET plutôt qu'expéditeur/destinataire ---

test("buildPrintHtml : gabarit note applique la mise en page note de service (DE/À/DATE/OBJET)", () => {
  const html = buildPrintHtml(baseData({
    style: TEMPLATES.note.style,
    titreNote: "NOTE DE SERVICE",
    de: "L'Adjoint au Maire",
    a: "Chefs de service",
    objet: "Fermeture estivale",
  }));

  assert.ok(html.includes("courrier-print-note"));
  assert.ok(html.includes("NOTE DE SERVICE"));
  assert.ok(html.includes("<strong>DE :</strong>"));
  assert.ok(html.includes("<strong>À :</strong>"));
  assert.ok(html.includes("L&#39;Adjoint au Maire"), "apostrophe échappée");
  assert.ok(!html.includes('class="courrier-print-exp"'), "pas de bloc expéditeur en mode note");
});

// --- paragraphes, titres, listes, citations ---

test("buildPrintHtml : titre Markdown devient un <h1..h6> selon le niveau", () => {
  const html = buildPrintHtml(baseData({ bodyRaw: "## Sous-titre\n\nCorps normal." }));
  assert.ok(html.includes("<h2>Sous-titre</h2>"));
});

test("buildPrintHtml : liste à puces devient <ul><li>", () => {
  const html = buildPrintHtml(baseData({ bodyRaw: "- premier point\n- second point" }));
  assert.ok(html.includes("<ul><li>premier point</li><li>second point</li></ul>"));
});

test("buildPrintHtml : liste numérotée devient <ol><li>", () => {
  const html = buildPrintHtml(baseData({ bodyRaw: "1. premier\n2. second" }));
  assert.ok(html.includes("<ol><li>premier</li><li>second</li></ol>"));
});

test("buildPrintHtml : citation devient <blockquote>", () => {
  const html = buildPrintHtml(baseData({ bodyRaw: "> Une citation importante." }));
  assert.ok(html.includes("<blockquote>Une citation importante.</blockquote>"));
});

test("buildPrintHtml : gras/italique/barré Markdown convertis en balises HTML", () => {
  const html = buildPrintHtml(baseData({ bodyRaw: "**gras** et *italique* et ~~barré~~." }));
  assert.ok(html.includes("<b>gras</b>"));
  assert.ok(html.includes("<i>italique</i>"));
  assert.ok(html.includes("<strike>barré</strike>"));
});

// --- alignements et espacements ---

test("buildPrintHtml : style.align 'both' (justifié) applique la classe courrier-print-justify", () => {
  const html = buildPrintHtml(baseData({ style: TEMPLATES.administratif.style, bodyRaw: "Un paragraphe." }));
  assert.ok(html.includes("courrier-print-justify"));
});

test("buildPrintHtml : gabarit note ('left') applique courrier-print-left, pas justify", () => {
  const html = buildPrintHtml(baseData({ style: TEMPLATES.note.style, bodyRaw: "Un paragraphe.", de: "A", a: "B" }));
  assert.ok(html.includes("courrier-print-left"));
  assert.ok(!html.includes("courrier-print-justify"));
});

test("buildPrintHtml : alinéa (première ligne) appliqué seulement si style.alinea est vrai", () => {
  const withAlinea = buildPrintHtml(baseData({ style: TEMPLATES.administratif.style, bodyRaw: "Un paragraphe." }));
  const withoutAlinea = buildPrintHtml(baseData({ style: TEMPLATES.commercial.style, bodyRaw: "Un paragraphe." }));
  assert.ok(withAlinea.includes("courrier-print-alinea"));
  assert.ok(!withoutAlinea.includes("courrier-print-alinea"));
});

test("buildPrintHtml : aucun style statique ni élément style dans le fragment HTML", () => {
  const html = buildPrintHtml(baseData());
  assert.doesNotMatch(html, /<style\b/i);
  assert.match(html, /--courrier-sender-width: 80mm/);
  assert.match(html, /class="courrier-print-page"/);
});

test("buildPrintHtml : la géométrie zonée vient du profil et exclut les floats historiques", () => {
  const html = buildPrintHtml(baseData());
  assert.match(html, /--courrier-sender-width: 80mm/);
  assert.match(html, /--courrier-recipient-width: 76mm/);
  assert.match(html, /--courrier-recipient-top-gap: 30mm/);
  assert.match(html, /--courrier-date-top-gap: 10mm/);
  assert.match(html, /--courrier-signature-top-gap: 10mm/);
  assert.ok(html.includes("courrier-print-zoned-addresses"));
  assert.ok(!html.includes("width: 50%"));
  assert.ok(!html.includes("width: 45%"));
  assert.ok(!html.includes("padding-top: 3cm"));
});

test("buildPrintHtml : layouts block, DIN et turc officiel ont des structures dédiées", () => {
  const us = buildPrintHtml(baseData({ layout: US_FULL_BLOCK_LAYOUT, profile: LETTER_PROFILES["en-US"], locale: "en-US", expediteur: "Sender", destinataire: "Recipient", placeDateLine: "New York, August 30, 2026", objet: "Request" }));
  assert.ok(us.includes("courrier-print-block"));
  assert.ok(!us.includes("courrier-print-zoned-addresses"));
  assert.ok(us.indexOf("New York") < us.indexOf("Recipient"));
  assert.ok(us.includes('class="courrier-print-block-date"'));
  assert.ok(us.includes('class="courrier-print-block-signature"'));
  assert.ok(us.includes("--courrier-block-date-align: left"));
  assert.ok(us.includes("--courrier-block-signature-align: left"));

  const din = buildPrintHtml(baseData({ layout: DIN5008_FORM_B_LAYOUT, profile: LETTER_PROFILES["de-DE"], locale: "de-DE", placeDateLine: "Berlin, 30. August 2026", objet: "Antrag" }));
  assert.ok(din.includes("courrier-print-din-address"));
  assert.ok(!din.includes("courrier-print-zoned-addresses"));
  assert.ok(din.includes("courrier-print-din-flow"));
  assert.ok(din.includes("--courrier-din-flow-top: 98mm"));
  assert.ok(din.includes("--courrier-din-address-left: 25mm"));

  const tr = buildPrintHtml(baseData({ layout: TR_OFFICIAL_LAYOUT, profile: LETTER_PROFILES["tr-TR"], locale: "tr-TR", expediteur: "\n\nInstitution\nAdresse\nVille\n\n", destinataire: "Destinataire", objet: "Başvuru", ref: "123", placeDateLine: "İstanbul, 30 Ağustos 2026" }));
  assert.ok(tr.includes("courrier-print-tr-metadata"));
  assert.ok(tr.includes("courrier-print-tr-footer"));
  assert.ok(tr.includes("Adresse"));
  assert.ok(tr.includes("Ville"));
  assert.ok(tr.indexOf("courrier-print-tr-header") < tr.indexOf("courrier-print-tr-metadata"));
  assert.ok(tr.indexOf("courrier-print-tr-subject") < tr.indexOf("courrier-print-tr-signature"));
  assert.ok(tr.includes("courrier-print-tr-recipient"));
});

// --- caractères français et échappement HTML ---

test("buildPrintHtml : accents et ponctuation française préservés", () => {
  const html = buildPrintHtml(baseData({ objet: "Réclamation à propos d'une créance impayée : à, é, è, ê, ç, œ" }));
  assert.ok(html.includes("Réclamation à propos"));
  assert.ok(html.includes("à, é, è, ê, ç, œ"));
});

test("buildPrintHtml : caractères HTML dangereux échappés dans le corps (pas d'injection)", () => {
  const html = buildPrintHtml(baseData({ bodyRaw: '<script>alert("x")</script> et une balise <b>fausse</b>.' }));
  assert.ok(!html.includes("<script>"), "aucun <script> littéral ne doit apparaître");
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("alert(«"), "le contenu reste échappé après la typographie française");
});

test("buildPrintHtml : objet contenant des caractères HTML est échappé", () => {
  const html = buildPrintHtml(baseData({ objet: "Litige < 500€ & > garantie" }));
  assert.ok(html.includes("Litige &lt; 500€ &amp; &gt; garantie"));
});

// --- document avec et sans image ---

test("buildPrintHtml : sans image, aucune balise <img>", () => {
  const html = buildPrintHtml(baseData());
  assert.ok(!html.includes("<img"));
});

test("buildPrintHtml : avec image de signature, une balise <img> en data URI base64 est présente", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const html = buildPrintHtml(baseData({ signatureImage: { data: png, ext: "png" } }));
  assert.match(html, /<img class="courrier-print-signature-image" src="data:image\/png;base64,[A-Za-z0-9+/=]+"/);
});

test("buildPrintHtml : avec image d'en-tête JPEG, data URI avec le bon type MIME", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const html = buildPrintHtml(baseData({ headerImage: { data: jpeg, ext: "jpeg" } }));
  assert.match(html, /<img class="courrier-print-header-image" src="data:image\/jpeg;base64,/);
});

test("buildPrintHtml : signature et en-tête peuvent coexister", () => {
  const html = buildPrintHtml(baseData({
    signatureImage: { data: new Uint8Array([1, 2, 3]), ext: "png" },
    headerImage: { data: new Uint8Array([4, 5, 6]), ext: "png" },
  }));
  assert.equal((html.match(/<img/g) || []).length, 2);
});

test("Markdown imprimé : styles combinés, échappements, listes, citation et sauts", () => {
  const bodyRaw = [
    String.raw`*italique* _penché_ **gras** __marqué__ ***double*** ___mixte___ **fort _imbriqué_** ~~barré~~ fichier_test_v2 \_littéral\_ \*étoile\* <angle>.`,
    "Nouvelle ligne.",
    "",
    "+ _puce_",
    "* __autre puce__",
    "",
    "1) **premier**",
    "2) _deuxième_",
    "",
    ">_citation_",
    "> suite",
  ].join("\r\n");
  const html = buildPrintHtml(baseData({ bodyRaw }));
  assert.ok(html.includes("<i>italique</i> <i>penché</i> <b>gras</b> <b>marqué</b> <b><i>double</i></b> <b><i>mixte</i></b> <b>fort </b><b><i>imbriqué</i></b> <strike>barré</strike>"));
  assert.ok(html.includes("fichier_test_v2 _littéral_ *étoile* &lt;angle&gt;.<br>Nouvelle ligne."));
  assert.ok(html.includes("<ul><li><i>puce</i></li><li><b>autre puce</b></li></ul>"));
  assert.ok(html.includes("<ol><li><b>premier</b></li><li><i>deuxième</i></li></ol>"));
  assert.ok(html.includes("<blockquote><i>citation</i><br>suite</blockquote>"));
});
