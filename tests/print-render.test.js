import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { buildPrintHtml } = await import(modulePath("src/export/print-render.js"));
const { TEMPLATES } = await import(modulePath("src/constants.js"));

function baseData(overrides = {}) {
  return {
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

test("buildPrintHtml : la police et sa taille (réglages) sont posées en variables CSS sur la page", () => {
  const html = buildPrintHtml(baseData({ fontFamily: "Times New Roman", fontSize: "24" }));
  assert.ok(html.includes("--courrier-print-font-family: Times New Roman"));
  assert.ok(html.includes("--courrier-print-font-size: 12pt"), "24 demi-points = 12pt");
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
  assert.ok(html.includes("&quot;x&quot;"), "guillemets échappés");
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
