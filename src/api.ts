import { TFile, type App } from "obsidian";
import { NewCourrierModal } from "./modals/new-courrier-modal.js";
import type { ChronoHost } from "./services/chrono.js";
import { exportCourrierDocx, type ExportDocxResult } from "./export/docx-export.js";
import { markSubmissionAsSent, type MarkAsSentResult } from "./services/courrier-submission.js";
import { extractFrontmatter } from "./utils/frontmatter.js";
import type { CourrierSettings, LetterLocale } from "./types.js";
import { resolveLetterLocale } from "./services/letter-locale.js";
import { normalizeSafeVaultPath, tryNormalizeSafeVaultPath } from "./utils/vault-path.js";

/** Données transmises par un greffon compagnon (Lot 14B — intégration
 * Feuillets) pour préparer une soumission éditoriale. Contrat minimal,
 * volontairement plat (aucun type partagé au moment de la compilation,
 * chaque plugin est bundlé séparément — voir `app.plugins.plugins`,
 * convention Obsidian standard) : `titre` seul est requis, tout le reste
 * est facultatif et absent silencieusement s'il n'est pas disponible côté
 * appelante. Ne JAMAIS ajouter ici un champ que Courrier n'utilise pas
 * réellement — ce fichier est le contrat public, une rupture pour
 * n'importe quel compagnon qui en dépendrait. */
export interface SubmissionDraftData {
  /** Titre du manuscrit — seul champ requis. */
  titre: string;
  auteur?: string;
  genre?: string;
  nombreMots?: number;
  synopsis?: string;
  /** Chemin vault du dossier ou fichier manuscrit, à titre indicatif dans
   * le corps préparé — jamais lu ni ouvert par Courrier. */
  manuscritPath?: string;
  /** Chemin vault d'un document déjà exporté (DOCX/EPUB/ODT/PDF), si la
   * compilation a déjà eu lieu — mentionné dans le corps, et proposé comme
   * pièce jointe si présent dans `pieceJointes` (voir ci-dessous) : jamais
   * joint automatiquement de son côté. */
  documentExportePath?: string;
  /** Chemins vault choisis explicitement par l'utilisatrice côté
   * compagnon (Lot 14C, ex. `SubmissionAttachmentsModal` de Feuillets) —
   * jamais rien de plus que ce qu'elle a coché là-bas. Reçues comme
   * "pièces jointes prévues" (`fm.pj`, voir `courrier-submission.ts`) :
   * ajoutables/retirables ensuite depuis le panneau, jamais copiées ni
   * envoyées par Courrier lui-même. */
  pieceJointes?: string[];
  /** Chemin RÉEL du dossier Édition du projet (Lot 14D) — résolu côté
   * Feuillets par `getEditionRoot`/`editionFolderPath` (le nom
   * effectivement présent sur le disque, jamais reconstruit indépendamment
   * ici). Remplace l'ancienne dérivation depuis `manuscritPath`
   * (`.../Édition` accentué, codé en dur) qui pouvait créer un second
   * dossier concurrent du vrai dossier "Edition" (sans accent) du projet —
   * bug constaté en test réel. Absent : la modale retombe sur son propre
   * défaut habituel (dossier du fichier actif). */
  editionFolderPath?: string;
  /** Fonction fournie par Feuillets pour générer directement le manuscrit
   * dans le paquet une fois le destinataire connu. */
  exportManuscritDocx?: (destinationFolderPath: string, suggestedBaseName: string) => Promise<string | undefined>;
  /** Fonction fournie par Feuillets pour exporter un document éditorial
   * Markdown individuel directement dans le paquet de soumission. */
  exportEditorialDocumentDocx?: (
    sourceFilePath: string,
    destinationFolderPath: string,
    suggestedBaseName: string
  ) => Promise<string | undefined>;
}

export type CreateSubmissionDraftResult = { success: true } | { success: false; message: string };

interface SubmissionLanguageText {
  intro: (title: string, genre: string, wordCount: string) => string;
  synopsisLabel: string;
  manuscriptLabel: string;
  exportedDocumentLabel: string;
  conclusion: string;
  detailSeparator: string;
}

const SUBMISSION_LANGUAGE_TEXT: Readonly<Record<LetterLocale, SubmissionLanguageText>> = {
  "fr-FR": {
    intro: (title, genre, wordCount) => `Je vous soumets mon manuscrit « ${title} »${genre}${wordCount}.`,
    synopsisLabel: "Synopsis :",
    manuscriptLabel: "Manuscrit",
    exportedDocumentLabel: "Document déjà exporté",
    conclusion: "Je reste à votre disposition pour tout complément d'information.",
    detailSeparator: " : ",
  },
  "en-GB": {
    intro: (title, genre, wordCount) => `I am submitting my manuscript “${title}”${genre}${wordCount}.`,
    synopsisLabel: "Synopsis:",
    manuscriptLabel: "Manuscript",
    exportedDocumentLabel: "Previously exported document",
    conclusion: "I would be pleased to provide any further information you may require.",
    detailSeparator: ": ",
  },
  "en-US": {
    intro: (title, genre, wordCount) => `I am submitting my manuscript “${title}”${genre}${wordCount}.`,
    synopsisLabel: "Synopsis:",
    manuscriptLabel: "Manuscript",
    exportedDocumentLabel: "Previously exported document",
    conclusion: "I would be happy to provide any additional information you may need.",
    detailSeparator: ": ",
  },
  "de-DE": {
    intro: (title, genre, wordCount) => `Hiermit reiche ich mein Manuskript „${title}“${genre}${wordCount} ein.`,
    synopsisLabel: "Synopsis:",
    manuscriptLabel: "Manuskript",
    exportedDocumentLabel: "Bereits exportiertes Dokument",
    conclusion: "Für Rückfragen oder ergänzende Informationen stehe ich Ihnen gerne zur Verfügung.",
    detailSeparator: ": ",
  },
  "es-ES": {
    intro: (title, genre, wordCount) => `Le presento mi manuscrito «${title}»${genre}${wordCount}.`,
    synopsisLabel: "Sinopsis:",
    manuscriptLabel: "Manuscrito",
    exportedDocumentLabel: "Documento exportado anteriormente",
    conclusion: "Quedo a su disposición para cualquier información adicional que necesite.",
    detailSeparator: ": ",
  },
  "tr-TR": {
    intro: (title, genre, wordCount) => `«${title}» başlıklı manuskriptimi${genre}${wordCount} değerlendirmeniz için sunuyorum.`,
    synopsisLabel: "Özet:",
    manuscriptLabel: "Manuskript",
    exportedDocumentLabel: "Daha önce dışa aktarılan belge",
    conclusion: "İhtiyaç duyabileceğiniz her türlü ek bilgi için memnuniyetle yardımcı olabilirim.",
    detailSeparator: ": ",
  },
};

function asSubmissionDetail(label: string, value: string | undefined, separator: string): string {
  return value && value.trim() ? `${label}${separator}${value.trim()}` : "";
}

/** Construit le corps initial d'une lettre de soumission éditoriale à
 * partir des données reçues — un modèle de soumission fixe, pas un fichier
 * dans `modelesFolder` (Lot 3) : ce texte n'existe que pour cette
 * intégration, il ne doit rien au dossier de modèles de texte de
 * l'utilisatrice. Chaque ligne facultative absente des données reçues est
 * simplement omise, jamais affichée avec une valeur vide ou "undefined". */
export function buildSubmissionBody(data: SubmissionDraftData, localeValue: LetterLocale = "fr-FR"): string {
  const locale = resolveLetterLocale(localeValue);
  const text = SUBMISSION_LANGUAGE_TEXT[locale];
  const genre = data.genre && data.genre.trim() ? ` (${data.genre.trim()})` : "";
  const hasWordCount = typeof data.nombreMots === "number" && Number.isFinite(data.nombreMots);
  const wordCount = hasWordCount
    ? locale === "fr-FR"
      ? `, ${data.nombreMots} mots`
      : locale === "de-DE"
        ? `, mit einem Umfang von etwa ${data.nombreMots} Wörtern`
        : locale === "tr-TR"
          ? `, yaklaşık ${data.nombreMots} kelime`
          : locale === "es-ES"
            ? `, de aproximadamente ${data.nombreMots} palabras`
            : `, approximately ${data.nombreMots} words`
    : "";
  const intro = text.intro(data.titre.trim(), genre, wordCount);

  const details = [
    asSubmissionDetail(text.manuscriptLabel, data.manuscritPath, text.detailSeparator),
    asSubmissionDetail(text.exportedDocumentLabel, data.documentExportePath, text.detailSeparator),
  ].filter(Boolean);

  const synopsisBlock = data.synopsis && data.synopsis.trim() ? `${text.synopsisLabel}\n${data.synopsis.trim()}` : "";

  const blocks = [intro, synopsisBlock, details.join("\n"), text.conclusion].filter(
    (block) => block.trim() !== ""
  );

  return blocks.join("\n\n");
}

export function buildSubmissionSubject(data: SubmissionDraftData, localeValue: LetterLocale = "fr-FR"): string {
  const locale = resolveLetterLocale(localeValue);
  const prefixes: Readonly<Record<LetterLocale, string>> = {
    "fr-FR": "Soumission éditoriale —",
    "en-GB": "Manuscript submission —",
    "en-US": "Manuscript submission —",
    "de-DE": "Manuskripteinreichung —",
    "es-ES": "Envío de manuscrito —",
    "tr-TR": "Manuskript gönderimi —",
  };
  return `${prefixes[locale]} ${data.titre.trim()}`;
}

/** Dossier de destination par défaut d'un brouillon de soumission (Lot
 * 14C, corrigé au Lot 14D) — `<editionFolderPath>/Soumissions`, à
 * l'intérieur du dossier Édition RÉEL transmis par l'appelante. Ne dérive
 * plus jamais ce chemin nous-mêmes depuis `manuscritPath` : c'est
 * exactement ce qui créait un second dossier "Édition" (accentué)
 * concurrent du vrai dossier "Edition" du projet Feuillets — voir
 * AUDIT-FIDELITE.md et le rapport du lot précédent. Chaîne vide si
 * `editionFolderPath` est absent — la modale retombe alors sur son propre
 * défaut habituel (dossier du fichier actif), jamais une erreur. Reste un
 * simple point de départ, toujours modifiable dans la modale avant de
 * créer le courrier. */
export function resolveSubmissionFolderPath(editionFolderPath: string | undefined): string {
  if (!editionFolderPath || !editionFolderPath.trim()) return "";
  const editionPath = normalizeSafeVaultPath(editionFolderPath.trim());
  return normalizeSafeVaultPath(`${editionPath}/Soumissions`);
}

/** API publique de Courrier (Lot 14B, voir `main.ts` : `plugin.api`, même
 * convention que Feuillets — `app.plugins.plugins["courrier"].api`).
 * Surface volontairement minimale : une seule méthode, qui ne fait
 * qu'OUVRIR la modale de création déjà préremplie — jamais de création
 * silencieuse, jamais d'envoi, jamais de contact ou d'expéditeur imposé.
 * L'utilisatrice garde la main sur chaque champ avant de cliquer "Créer"
 * elle-même (voir `NewCourrierModal`). */
export interface CourrierPublicApi {
  createSubmissionDraft(data: SubmissionDraftData): CreateSubmissionDraftResult;
  exportSubmissionDocx(filePath: string): Promise<ExportDocxResult>;
  markSubmissionAsSent(
    filePath: string,
    dates?: { dateEnvoi?: string; dateRelance?: string }
  ): Promise<MarkAsSentResult>;
}

type ApiHost = ChronoHost & { app: App; settings: CourrierSettings };

async function submissionFile(host: ApiHost, filePath: string): Promise<{ file: TFile; fm: Record<string, unknown> } | null> {
  const normalized = tryNormalizeSafeVaultPath(filePath);
  if (!normalized) return null;
  const file = host.app.vault.getAbstractFileByPath(normalized);
  if (!(file instanceof TFile)) return null;
  const cache = host.app.metadataCache.getFileCache(file);
  const fm = cache?.frontmatter ?? extractFrontmatter(await host.app.vault.read(file));
  return { file, fm };
}

export async function exportSubmissionDocx(host: ApiHost, filePath: string): Promise<ExportDocxResult> {
  const resolved = await submissionFile(host, filePath);
  if (!resolved) return { success: false, message: "Lettre de soumission introuvable." };
  return exportCourrierDocx(host.app, host.settings, resolved.file);
}

export async function markApiSubmissionAsSent(
  host: ApiHost,
  filePath: string,
  dates: { dateEnvoi?: string; dateRelance?: string } = {}
): Promise<MarkAsSentResult> {
  const resolved = await submissionFile(host, filePath);
  if (!resolved) return { success: false, message: "Lettre de soumission introuvable." };
  return markSubmissionAsSent(host.app, resolved.file, resolved.fm, dates);
}

export function createSubmissionDraft(host: ChronoHost & { app: App }, data: SubmissionDraftData): CreateSubmissionDraftResult {
  if (!data || !data.titre || !data.titre.trim()) {
    return { success: false, message: "Titre du manuscrit manquant — impossible de préparer une soumission." };
  }

  let folderPath: string;
  try {
    folderPath = resolveSubmissionFolderPath(data.editionFolderPath);
  } catch {
    return { success: false, message: "Dossier Édition invalide — impossible de préparer la soumission." };
  }

  const initialLocale: LetterLocale = "fr-FR";
  new NewCourrierModal(host.app, host, {
    templateKey: "commercial",
    title: `Soumission — ${data.titre.trim()}`,
    objet: buildSubmissionSubject(data, initialLocale),
    initialBody: buildSubmissionBody(data, initialLocale),
    submissionBodyForLocale: (locale) => buildSubmissionBody(data, locale),
    submissionSubjectForLocale: (locale) => buildSubmissionSubject(data, locale),
    folderPath,
    submissionProjectName: data.titre.trim(),
    modelOrigin: "Modèle intégré par défaut",
    pieceJointes: data.pieceJointes,
    exportManuscritDocx: data.exportManuscritDocx,
    exportEditorialDocumentDocx: data.exportEditorialDocumentDocx,
  }).open();

  return { success: true };
}
