import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { getSuiviField, setSuiviField, updateField, extractFrontmatter, extractBody } = await import(
  modulePath("src/utils/frontmatter.js")
);
const { createFrontmatterFixture } = await import("./helpers/fake-vault.js");

// --- extractFrontmatter / extractBody (repli de lecture) ---

test("extractFrontmatter : lit un frontmatter valide", () => {
  const content = "---\nmodele: administratif\nobjet: Demande de subvention\n---\n\nBonjour.\n";
  const fm = extractFrontmatter(content);
  assert.equal(fm.modele, "administratif");
  assert.equal(fm.objet, "Demande de subvention");
});

test("extractFrontmatter : fichier sans frontmatter renvoie un objet vide, sans lever", () => {
  assert.deepEqual(extractFrontmatter("Juste du texte, sans bloc frontmatter.\n"), {});
  assert.deepEqual(extractFrontmatter(""), {});
});

test("extractFrontmatter : YAML invalide (bloc présent mais illisible) renvoie un objet vide, sans lever", () => {
  const content = "---\n***totalement invalide, aucun deux-points***\n---\n\nCorps.\n";
  assert.doesNotThrow(() => extractFrontmatter(content));
  assert.deepEqual(extractFrontmatter(content), {});
});

test("extractFrontmatter : lit un champ suivi imbriqué", () => {
  const content = "---\nmodele: administratif\nsuivi:\n  statut: Envoyé\n  date_relance: 2026-09-01\n---\n\nCorps.\n";
  const fm = extractFrontmatter(content);
  assert.equal(fm.suivi.statut, "Envoyé");
  assert.equal(fm.suivi.date_relance, "2026-09-01");
});

test("extractBody : conserve le corps hors frontmatter (avec .trim(), comportement d'origine)", () => {
  const content = "---\nmodele: administratif\n---\n\nCeci est le corps.\n\nDeuxième paragraphe.\n";
  assert.equal(extractBody(content), "Ceci est le corps.\n\nDeuxième paragraphe.");
});

test("extractBody : fichier sans frontmatter renvoie le contenu entier (trimé)", () => {
  assert.equal(extractBody("  Juste du texte.  \n"), "Juste du texte.");
});

// --- getSuiviField (lecture, avec repli ancien emplacement) ---

test("getSuiviField : lit un champ imbriqué sous suivi en priorité", () => {
  const fm = { suivi: { statut: "Envoyé" }, statut: "Brouillon" };
  assert.equal(getSuiviField(fm, "statut"), "Envoyé");
});

test("getSuiviField : compatibilité — repli sur l'ancien champ à la racine si absent de suivi", () => {
  const fm = { statut: "Traité" };
  assert.equal(getSuiviField(fm, "statut"), "Traité");
});

test("getSuiviField : suivi absent entièrement, repli sur la racine", () => {
  const fm = { date_relance: "2026-01-01" };
  assert.equal(getSuiviField(fm, "date_relance"), "2026-01-01");
});

test("getSuiviField : ni suivi ni racine — renvoie undefined", () => {
  assert.equal(getSuiviField({}, "statut"), undefined);
});

// --- setSuiviField (écriture, via processFrontMatter) ---

test("setSuiviField : crée le sous-objet suivi lorsqu'il est absent", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "---\nmodele: administratif\n---\nCorps.\n");
  await setSuiviField(app, file, "statut", "Envoyé");
  const fm = extractFrontmatter(file.content);
  assert.equal(fm.suivi.statut, "Envoyé");
});

test("setSuiviField : écrit désormais toujours sous suivi, jamais à la racine", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "---\nmodele: administratif\n---\nCorps.\n");
  await setSuiviField(app, file, "statut", "Envoyé");
  const fm = extractFrontmatter(file.content);
  assert.equal(fm.statut, undefined, "le champ ne doit jamais être écrit à la racine");
});

test("setSuiviField : migre et nettoie un ancien champ de suivi présent à la racine", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "---\nmodele: administratif\nstatut: Brouillon\n---\nCorps.\n");
  await setSuiviField(app, file, "statut", "Envoyé");
  const fm = extractFrontmatter(file.content);
  assert.equal(fm.suivi.statut, "Envoyé");
  assert.equal(fm.statut, undefined, "l'ancien emplacement racine est nettoyé après écriture");
});

test("setSuiviField : valeur vide supprime la clé plutôt que d'y stocker une chaîne vide", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "---\nmodele: administratif\nsuivi:\n  statut: Envoyé\n---\nCorps.\n");
  await setSuiviField(app, file, "statut", "");
  const fm = extractFrontmatter(file.content);
  assert.equal(Object.hasOwn(fm.suivi ?? {}, "statut"), false);
});

test("setSuiviField : supprime le sous-objet suivi entier s'il devient vide", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "---\nmodele: administratif\nsuivi:\n  statut: Envoyé\n---\nCorps.\n");
  await setSuiviField(app, file, "statut", "");
  const fm = extractFrontmatter(file.content);
  assert.equal(Object.hasOwn(fm, "suivi"), false);
});

test("setSuiviField : conserve les propriétés YAML inconnues du plugin", async () => {
  const { file, app } = createFrontmatterFixture(
    "Courrier/Test.md",
    "---\nmodele: administratif\nchamp_personnalise: valeur utilisateur\n---\nCorps.\n"
  );
  await setSuiviField(app, file, "statut", "Envoyé");
  const fm = extractFrontmatter(file.content);
  assert.equal(fm.champ_personnalise, "valeur utilisateur");
});

test("setSuiviField : ne modifie jamais le corps Markdown (préservation exacte, retours à la ligne compris)", async () => {
  const body = "Corps avec plusieurs\nlignes.\n\nEt un second paragraphe.\n";
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", `---\nmodele: administratif\n---\n\n${body}`);
  await setSuiviField(app, file, "statut", "Envoyé");
  assert.ok(file.content.endsWith(`\n${body}`) || file.content.endsWith(body), "le corps doit rester identique octet pour octet");
  assert.equal(extractBody(file.content), body.trim());
});

// --- updateField (écriture à la racine, champs de contenu) ---

test("updateField : modifie un champ existant à la racine", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "---\nmodele: administratif\nobjet: Ancien objet\n---\nCorps.\n");
  await updateField(app, file, "objet", "Nouvel objet");
  const fm = extractFrontmatter(file.content);
  assert.equal(fm.objet, "Nouvel objet");
});

test("updateField : ajoute un nouveau champ absent jusqu'ici", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "---\nmodele: administratif\n---\nCorps.\n");
  await updateField(app, file, "lieu", "Hôtel de Ville");
  const fm = extractFrontmatter(file.content);
  assert.equal(fm.lieu, "Hôtel de Ville");
});

test("updateField : valeur vide supprime la clé", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "---\nmodele: administratif\nobjet: À vider\n---\nCorps.\n");
  await updateField(app, file, "objet", "");
  const fm = extractFrontmatter(file.content);
  assert.equal(Object.hasOwn(fm, "objet"), false);
});

test("updateField : conserve les propriétés inconnues et le sous-objet suivi intact", async () => {
  const { file, app } = createFrontmatterFixture(
    "Courrier/Test.md",
    "---\nmodele: administratif\nsuivi:\n  statut: Envoyé\nchamp_personnalise: gardé\n---\nCorps.\n"
  );
  await updateField(app, file, "objet", "Nouveau");
  const fm = extractFrontmatter(file.content);
  assert.equal(fm.champ_personnalise, "gardé");
  assert.equal(fm.suivi.statut, "Envoyé");
});

test("updateField : ne modifie jamais le corps Markdown", async () => {
  const body = "Ligne un.\nLigne deux.\n\nParagraphe suivant.\n";
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", `---\nmodele: administratif\n---\n\n${body}`);
  await updateField(app, file, "objet", "Test");
  assert.equal(extractBody(file.content), body.trim());
});

test("updateField : fonctionne même sur un fichier sans frontmatter existant (en crée un)", async () => {
  const { file, app } = createFrontmatterFixture("Courrier/Test.md", "Corps sans frontmatter du tout.\n");
  await updateField(app, file, "objet", "Ajouté après coup");
  const fm = extractFrontmatter(file.content);
  assert.equal(fm.objet, "Ajouté après coup");
});
