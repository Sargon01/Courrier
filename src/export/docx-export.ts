import { withSubmissionWrite } from "../utils/frontmatter.js";
import { isArchivedPath, isSent, submissionDestination } from "../services/editorial-packet.js";
import { Notice, TFile, type App } from "obsidian";
import { TEMPLATES } from "../constants.js";
import { extractBody, extractFrontmatter, getSuiviField } from "../utils/frontmatter.js";
import { replaceDynamicVars, type DynamicVarsContext } from "../utils/dynamic-vars.js";
import { cleanLetterTypography } from "../utils/letter-typography.js";
import { buildExpediteurBlock } from "../utils/expediteur.js";
import { getPieceJointes } from "../services/courrier-submission.js";
import { validateBeforeExport } from "../services/validation.js";
import { buildDocxBuffer } from "./docx-builder.js";
import { resolveExportPath } from "./export-path.js";
import { normalizeSafeVaultPath, tryNormalizeSafeVaultPath } from "../utils/vault-path.js";
import { formatLetterDate, formatPlaceDateLine, getLetterProfile } from "../services/letter-profiles.js";
import { resolveLetterLocale } from "../services/letter-locale.js";
import { getLetterLayout } from "../services/letter-layouts.js";
import type { CourrierFrontmatter, CourrierSettings, DocxImage, LetterLayoutProfile, LetterLocale, LetterProfile, LetterTemplate, TemplateKey } from "../types.js";

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Formate `fm.pj` pour l'affichage dans le document exporté — noms de
 * fichier (sans le chemin complet) séparés par une virgule. Réutilise
 * `getPieceJointes` (Lot 14C) plutôt que de reparcourir `fm.pj` soi-même
 * ici : un seul endroit qui sait lire aussi bien la nouvelle forme
 * (liste) que l'ancienne (chaîne unique). */
function formatPieceJointes(fm: CourrierFrontmatter): string {
  return getPieceJointes(fm)
    .map((path) => path.split("/").pop() || path)
    .join(", ");
}

/** Données préparées à partir d'un courrier, avant résolution des images
 * (voir `loadDocxImage` plus bas) — étape intermédiaire entre la lecture
 * du fichier et l'appel à `buildDocxBuffer` (Lot 4). */
interface PreparedExportData {
  locale: LetterLocale;
  profile: LetterProfile;
  placeDateLine: string;
  layout: LetterLayoutProfile;
  fm: CourrierFrontmatter;
  template: LetterTemplate;
  bodyRaw: string;
  expediteur: string;
  destinataire: string;
  lieu: string;
  dateStr: string;
  objet: string;
  ref: string;
  pj: string;
  suiviPar: string;
  sousCouvert: string;
  modeEnvoi: string;
  mentions: string;
  signature: string;
  titreNote: string;
  de: string;
  a: string;
  enTeteImage: string;
  signatureImagePath: string;
}

/** Formate une valeur de champ multi-lignes (expéditeur, destinataire,
 * signature) — port fidèle de `formatText` (interne à `prepareExportData`
 * dans reference/main.js) : les tableaux sont joints ligne à ligne après
 * typographie individuelle, tout le reste passe par `cleanLetterTypography`
 * après coercition en chaîne. */
function formatText(value: unknown, locale: LetterLocale): string {
  if (!value) return "";
  if (Array.isArray(value)) {
    return value.map((v) => cleanLetterTypography(toStringSafe(v), locale)).join("\n");
  }
  return cleanLetterTypography(toStringSafe(value), locale);
}

/** Coercition en chaîne sans `no-base-to-string` — narrowing réel pour les
 * types usuels, repli documenté pour tout autre type (jamais atteint en
 * pratique : ces champs YAML sont toujours des chaînes ou des tableaux de
 * chaînes dans ce plugin). Même pattern qu'aux lots précédents. */
function toStringSafe(value: unknown): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return String(value);
}

/** Lit le courrier actif, extrait sa frontmatter et son corps, résout les
 * variables dynamiques `{{...}}`, et prépare toutes les chaînes déjà
 * typographiées nécessaires à `buildDocxBuffer` — port fidèle de
 * `prepareExportData` (reference/main.js lignes 1250-1300).
 *
 * Utilise le cache de métadonnées d'Obsidian en priorité (API publique
 * `metadataCache.getFileCache`), avec repli sur `extractFrontmatter`/
 * `extractBody` (Lot 2) si le cache n'est pas encore disponible — même
 * garantie que l'original. Ne modifie jamais le fichier : lecture seule.
 *
 * `settings` (Lot 13) sert uniquement de repli : si le courrier ne précise
 * pas son propre `expediteur`/`lieu`/`signature_image`/`en_tete_image`,
 * l'identité d'expéditeur par défaut des réglages est utilisée à la place
 * — jamais l'inverse (une valeur déjà présente dans le courrier n'est
 * jamais écrasée), exactement comme la surcharge par courrier de
 * l'original (voir AUDIT-FIDELITE.md §9). */
export async function prepareExportData(app: App, settings: CourrierSettings, file: TFile): Promise<PreparedExportData> {
  const rawContent = await app.vault.read(file);
  const cache = app.metadataCache.getFileCache(file);
  const fm: CourrierFrontmatter = cache && cache.frontmatter ? cache.frontmatter : extractFrontmatter(rawContent);

  const modelKey: TemplateKey = typeof fm.modele === "string" && fm.modele in TEMPLATES ? (fm.modele as TemplateKey) : "administratif";
  const template = TEMPLATES[modelKey];
  const locale = resolveLetterLocale(fm.locale);
  const profile = getLetterProfile(locale);
  const layout = getLetterLayout(locale, modelKey);

  const bodyExtracted = extractBody(rawContent);

  // Contexte de résolution des variables dynamiques : destinataire et
  // expéditeur, s'ils sont des chaînes multi-lignes, sont éclatés en
  // {nom, adresse} (première/deuxième ligne) pour {{destinataire.nom}} etc.
  const context: DynamicVarsContext = { ...fm };
  const destRaw = fm.destinataire;
  if (typeof destRaw === "string") {
    const lines = destRaw.split("\n");
    context.destinataire = { nom: lines[0] || "", adresse: lines[1] || "" };
  } else {
    context.destinataire = destRaw;
  }
  const expRaw = fm.expediteur;
  if (typeof expRaw === "string") {
    const lines = expRaw.split("\n");
    context.expediteur = { nom: lines[0] || "", adresse: lines[1] || "" };
  } else {
    context.expediteur = expRaw;
  }

  const bodyRaw = replaceDynamicVars(bodyExtracted, context);

  const dateField = asString(fm.date);
  const defaultExpediteur = cleanLetterTypography(buildExpediteurBlock(settings), locale);
  const expediteurText = formatText(fm.expediteur, locale) || defaultExpediteur;
  const lieu = cleanLetterTypography(asString(fm.lieu) || settings.expediteurLieuSignature || "Hôtel de Ville", locale);
  const dateStr = dateField ? cleanLetterTypography(dateField, locale) : formatLetterDate(new Date(), locale);

  return {
    locale,
    profile,
    placeDateLine: formatPlaceDateLine(lieu, dateStr, locale),
    layout,
    fm,
    template,
    bodyRaw,
    expediteur: expediteurText,
    destinataire: formatText(fm.destinataire, locale),
    lieu,
    dateStr,
    objet: cleanLetterTypography(asString(fm.objet), locale),
    ref: cleanLetterTypography(asString(fm.ref) || asString(fm.reference), locale),
    // `fm.pj` est désormais une liste de chemins vault (Lot 14C, voir
    // `getPieceJointes`/`courrier-submission.ts`) plutôt qu'un texte libre
    // — affichée ici par noms de fichier, séparés par une virgule. Un
    // ancien courrier avec `pj` en simple chaîne reste lu tel quel
    // (`getPieceJointes` normalise les deux formes), fidèle à l'original
    // pour ce cas précis.
    pj: cleanLetterTypography(formatPieceJointes(fm) || asString(fm.pieces_jointes), locale),
    suiviPar: cleanLetterTypography(asString(fm.suivi_par), locale),
    sousCouvert: cleanLetterTypography(asString(fm.sous_couvert), locale),
    modeEnvoi: cleanLetterTypography(asString(getSuiviField(fm, "mode_envoi")) || asString(fm.mode_envoi), locale),
    mentions: cleanLetterTypography(asString(fm.mentions), locale),
    signature: formatText(fm.signature, locale) || expediteurText,
    titreNote: cleanLetterTypography(asString(fm.titre_note) || "NOTE DE SERVICE", locale),
    de: cleanLetterTypography(asString(fm.de), locale),
    a: cleanLetterTypography(asString(fm.a), locale),
    enTeteImage: asString(fm.en_tete_image) || settings.expediteurEnTeteImage,
    signatureImagePath: asString(fm.signature_image) || settings.expediteurSignatureImage,
  };
}

/** Lit une image depuis le coffre pour l'embarquer dans le DOCX — port
 * fidèle de la partie lecture de `generateImageXml`
 * (reference/main.js lignes 1391-1396). La construction du XML elle-même
 * vit dans `docx-builder.ts` (Lot 4), qui ne touche plus au coffre.
 *
 * Silencieux par conception (renvoie `null`, ne lève jamais) : une image
 * absente ou illisible ne doit jamais faire échouer l'export du courrier,
 * seulement l'omettre — comportement d'origine préservé. */
export async function loadDocxImage(app: App, imagePath: string): Promise<DocxImage | null> {
  const normalized = typeof imagePath === "string" ? tryNormalizeSafeVaultPath(imagePath) : null;
  if (!normalized) return null;
  const abstractFile = app.vault.getAbstractFileByPath(normalized);
  if (!(abstractFile instanceof TFile)) return null;
  try {
    const data = await app.vault.readBinary(abstractFile);
    const lastExt = normalized.split(".").pop()?.toLowerCase();
    const ext: "png" | "jpeg" = lastExt === "jpg" || lastExt === "jpeg" ? "jpeg" : "png";
    return { data: new Uint8Array(data), ext };
  } catch {
    return null;
  }
}

export type ExportDocxResult =
  | { success: true; path: string }
  | { success: false; message: string };

/** Orchestration complète de l'export DOCX d'un courrier — équivalent de
 * `exportCourrierDocx` (reference/main.js lignes 1450-1463), reconstruit
 * autour des modules déjà portés (Lots 1-4).
 *
 * Étapes, dans cet ordre strict (la validation a lieu AVANT toute
 * écriture, y compris avant la génération du buffer DOCX) :
 *  1. lecture + préparation des données (`prepareExportData`) ;
 *  2. validation des champs requis (`validateBeforeExport`, Lot 3) — arrêt
 *     immédiat si des champs manquent, sans construire ni écrire quoi que
 *     ce soit ;
 *  3. résolution des images signature/en-tête (silencieuse en cas
 *     d'échec — voir `loadDocxImage`) ;
 *  4. génération du buffer (`buildDocxBuffer`, Lot 4, moteur pur) ;
 *  5. calcul d'un chemin de sortie sûr et non destructeur
 *     (`resolveExportPath`, Lot 5) ;
 *  6. écriture via `vault.createBinary` (API Vault publique — jamais
 *     `vault.adapter.writeBinary`, voir INVENTORY.md §13.1).
 *
 * Toute erreur à n'importe quelle étape est rattrapée, journalée
 * (`console.error`) et transformée en `Notice` claire — jamais de plantage
 * silencieux, jamais de message technique brut affiché à l'utilisatrice. */
export async function prepareCourrierDocx(app: App, settings: CourrierSettings, file: TFile, identityHeader?: string) {
  const data = await prepareExportData(app, settings, file);

  const missing = validateBeforeExport(data.fm, data.template);
  if (missing.length > 0) throw new Error(`Export impossible — champ(s) requis manquant(s) : ${missing.join(", ")}`);

  const [signatureImage, headerImage] = await Promise.all([
    loadDocxImage(app, data.signatureImagePath),
    loadDocxImage(app, data.enTeteImage),
  ]);

  const buffer = buildDocxBuffer({
    identityHeader,
    locale: data.locale,
    profile: data.profile,
    placeDateLine: data.placeDateLine,
    layout: data.layout,
    style: data.template.style,
    bodyRaw: data.bodyRaw,
    expediteur: data.expediteur,
    destinataire: data.destinataire,
    lieu: data.lieu,
    dateStr: data.dateStr,
    objet: data.objet,
    ref: data.ref,
    pj: data.fm.dossier_editorial ? "" : data.pj,
    suiviPar: data.suiviPar,
    sousCouvert: data.sousCouvert,
    modeEnvoi: data.modeEnvoi,
    mentions: data.mentions,
    signature: data.signature,
    titreNote: data.titreNote,
    de: data.de,
    a: data.a,
    signatureImage,
    headerImage,
    fontFamily: settings.fontFamily,
    fontSize: settings.fontSize,
    marginDxa: settings.marginDxa,
  });

  return { data, buffer };
}

export async function exportCourrierDocx(app: App, settings: CourrierSettings, file: TFile): Promise<ExportDocxResult> {
  try {
    const path = await withSubmissionWrite(file, async () => {
      const { data, buffer } = await prepareCourrierDocx(app, settings, file);
      const packagePathRaw = asString(data.fm.dossier_a_envoyer);
      if (isArchivedPath(file.path) || (packagePathRaw && isSent(data.fm))) {
        throw new Error("Ce dossier est archivé.");
      }
      const packagePath = data.fm.dossier_editorial
        ? submissionDestination(app, file, data.fm)?.path
        : packagePathRaw ? normalizeSafeVaultPath(packagePathRaw) : "";
      if (packagePath === undefined || (packagePath && isArchivedPath(packagePath))) throw new Error("Le dossier à envoyer est indisponible.");
      const folderPath = packagePath || (file.parent?.path ?? "");
      const projectName = asString(data.fm.projet);
      const recipientName = asString(data.fm.destinataire_nom) || asString(data.fm.destinataire).split("\n")[0];
      const exportBaseName = packagePath && projectName && recipientName
        ? `Lettre - ${projectName} - ${recipientName}`
        : file.basename;
      const destination = resolveExportPath(app, folderPath, exportBaseName, "docx");
      await app.vault.createBinary(destination, buffer);
      return destination;
    });

    new Notice(`Courrier exporté en .docx : ${path}`);
    return { success: true, path };
  } catch (err) {
    console.error(err);
    const message = `Erreur d'export DOCX : ${err instanceof Error ? err.message : String(err)}`;
    new Notice(message);
    return { success: false, message };
  }
}
