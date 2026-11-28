import { isKnownTemplateKey } from "./constants.js";
import { editorialSubmission, feuilletsPacketApi, missingPacketFiles, openEditorialSubmission, submissionDestination, submissionArchive, submissionPlan, submissionRecord, submissionRecipient, type PacketLetter, type EditorialSubmission } from "./services/editorial-packet.js";
import { TFile, TFolder, type App } from "obsidian";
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
  editorialSubmission?: EditorialSubmission;
  initialBody?: string;
  sender?: string;
  onCreated?: (path: string) => void;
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

export interface ProjectSubmissionSummary {
  letterPath?: string;
  recordPath?: string;
  folderPath?: string;
  archivePath?: string;
  recipient: string;
  status: string;
  sentDate?: string;
  reminderDate?: string;
  manuscriptDocxReady: boolean;
  letterDocxReady: boolean;
  missingFiles?: string[];
  dossierReady?: boolean;
}

export interface SubmissionLetterData {
  filePath: string;
  titre: string;
  editionFolderPath: string;
  editorialSubmission: EditorialSubmission;
  onCreated?: (path: string) => void;
}
type PrepareSubmissionFromLetterResult = { success: true; path?: string } | { success: false; message: string };

export type CreateSubmissionDraftResult = { success: true } | { success: false; message: string };

interface SubmissionLanguageText {
  intro: (title: string, genre: string, wordCount: string) => string;
  synopsisLabel: string;
  conclusion: string;
}

const SUBMISSION_LANGUAGE_TEXT: Readonly<Record<LetterLocale, SubmissionLanguageText>> = {
  "fr-FR": {
    intro: (title, genre, wordCount) => `Je vous soumets mon manuscrit « ${title} »${genre}${wordCount}.`,
    synopsisLabel: "Synopsis :",
    conclusion: "Je reste à votre disposition pour tout complément d'information.",
  },
  "en-GB": {
    intro: (title, genre, wordCount) => `I am submitting my manuscript “${title}”${genre}${wordCount}.`,
    synopsisLabel: "Synopsis:",
    conclusion: "I would be pleased to provide any further information you may require.",
  },
  "en-US": {
    intro: (title, genre, wordCount) => `I am submitting my manuscript “${title}”${genre}${wordCount}.`,
    synopsisLabel: "Synopsis:",
    conclusion: "I would be happy to provide any additional information you may need.",
  },
  "de-DE": {
    intro: (title, genre, wordCount) => `Hiermit reiche ich mein Manuskript „${title}“${genre}${wordCount} ein.`,
    synopsisLabel: "Synopsis:",
    conclusion: "Für Rückfragen oder ergänzende Informationen stehe ich Ihnen gerne zur Verfügung.",
  },
  "es-ES": {
    intro: (title, genre, wordCount) => `Le presento mi manuscrito «${title}»${genre}${wordCount}.`,
    synopsisLabel: "Sinopsis:",
    conclusion: "Quedo a su disposición para cualquier información adicional que necesite.",
  },
  "tr-TR": {
    intro: (title, genre, wordCount) => `«${title}» başlıklı manuskriptimi${genre}${wordCount} değerlendirmeniz için sunuyorum.`,
    synopsisLabel: "Özet:",
    conclusion: "İhtiyaç duyabileceğiniz her türlü ek bilgi için memnuniyetle yardımcı olabilirim.",
  },
};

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

  const synopsisBlock = data.synopsis && data.synopsis.trim() ? `${text.synopsisLabel}\n${data.synopsis.trim()}` : "";

  const blocks = [intro, synopsisBlock, text.conclusion].filter(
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
  getPacketLetter(filePath: string): PacketLetter | undefined;
  prepareSubmissionFromLetter(data: SubmissionLetterData): Promise<PrepareSubmissionFromLetterResult>;
  createSubmissionDraft(data: SubmissionDraftData): CreateSubmissionDraftResult;
  listProjectSubmissions(editionFolderPath: string): Promise<ProjectSubmissionSummary[]>;
  openSubmissionPacket(filePath: string): Promise<{ success: boolean; message?: string }>;
  duplicateSubmission(filePath: string): Promise<CreateSubmissionDraftResult>;
  exportSubmissionDocx(filePath: string): Promise<ExportDocxResult>;
  markSubmissionAsSent(
    filePath: string,
    dates?: { dateEnvoi?: string; dateRelance?: string }
  ): Promise<MarkAsSentResult>;
}

type ApiHost = ChronoHost & { app: App; settings: CourrierSettings };

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function submissionPackage(app: App, folder: TFolder, fm: Record<string, unknown>): TFolder | undefined {
  const configured = nonEmptyString(fm.dossier_a_envoyer);
  if (configured) {
    const configuredPath = tryNormalizeSafeVaultPath(configured);
    const configuredFolder = configuredPath ? app.vault.getAbstractFileByPath(configuredPath) : null;
    if (configuredFolder instanceof TFolder) return configuredFolder;
  }
  const conventional = folder.children.find((child) => child instanceof TFolder && child.name === "Dossier à envoyer");
  return conventional instanceof TFolder ? conventional : undefined;
}

async function submissionSummary(app: App, folder: TFolder): Promise<ProjectSubmissionSummary> {
  const letter = submissionRecord(folder);
  let fm: Record<string, unknown> = {};
  if (letter) {
    try {
      fm = extractFrontmatter(await app.vault.read(letter));
    } catch {
      const cached = app.metadataCache.getFileCache(letter)?.frontmatter;
      if (cached && typeof cached === "object" && !Array.isArray(cached)) fm = cached;
    }
  }

  const recipient = submissionRecipient(fm) ?? folder.name;
  const rawSuivi = fm.suivi;
  const suivi = rawSuivi && typeof rawSuivi === "object" && !Array.isArray(rawSuivi)
    ? rawSuivi as Record<string, unknown>
    : {};
  const status = nonEmptyString(suivi.statut) ?? "Brouillon";
  const sentDate = nonEmptyString(suivi.date_envoi);
  const reminderDate = nonEmptyString(suivi.date_relance);
  const data = editorialSubmission(fm);
  const packet = data && letter ? submissionDestination(app, letter, fm) : submissionPackage(app, folder, fm);
  const archived = letter && fm.dossier_archive ? submissionArchive(app, letter, fm) : null;
  const tracked = fm.dossier_archive ? archived : packet;
  const missing = data ? missingPacketFiles(tracked, data.expected)
    : fm.dossier_editorial ? ["Configuration du dossier invalide"] : undefined;
  const docxFiles = tracked?.children.filter((child): child is TFile => child instanceof TFile && child.extension === "docx") ?? [];
  const lowerNames = docxFiles.map((file) => file.basename.toLocaleLowerCase("fr"));

  return {
    ...(letter ? fm.sans_lettre === true ? { recordPath: letter.path } : { letterPath: letter.path } : {}),
    ...(packet ? { folderPath: packet.path } : {}),
    ...(archived ? { archivePath: archived.path } : {}),
    recipient,
    status,
    ...(sentDate ? { sentDate } : {}),
    ...(reminderDate ? { reminderDate } : {}),
    ...(missing ? { missingFiles: missing, dossierReady: missing.length === 0 } : {}),
    manuscriptDocxReady: lowerNames.some((name) => name.includes("manuscrit")),
    letterDocxReady: lowerNames.some((name) => name.includes("lettre")),
  };
}

export async function listProjectSubmissions(
  host: ApiHost,
  editionFolderPath: string,
): Promise<ProjectSubmissionSummary[]> {
  let submissionsPath: string;
  try {
    submissionsPath = resolveSubmissionFolderPath(editionFolderPath);
  } catch {
    return [];
  }
  if (!submissionsPath) return [];
  const submissions = host.app.vault.getAbstractFileByPath(submissionsPath);
  if (!(submissions instanceof TFolder)) return [];
  const folders = submissions.children.filter((child): child is TFolder =>
    child instanceof TFolder && child.name !== "Versions envoyées" && !!submissionRecord(child));
  const summaries = await Promise.all(folders.map((folder) => submissionSummary(host.app, folder)));
  return [...summaries].sort((a, b) => a.recipient.localeCompare(b.recipient, "fr"));
}

async function submissionFile(host: ApiHost, filePath: string): Promise<{ file: TFile; fm: Record<string, unknown> } | null> {
  const normalized = tryNormalizeSafeVaultPath(filePath);
  if (!normalized) return null;
  const file = host.app.vault.getAbstractFileByPath(normalized);
  if (!(file instanceof TFile)) return null;
  const fm = extractFrontmatter(await host.app.vault.read(file));
  return { file, fm };
}

function openSubmissionCopy(
  host: ApiHost,
  file: TFile,
  fm: Record<string, unknown>,
  submission: { title: string; folderPath: string; packet: EditorialSubmission; onCreated?: (path: string) => void },
  keepRecipient: boolean,
): CreateSubmissionDraftResult {
  if (!isKnownTemplateKey(fm.modele) || fm.sans_lettre === true) {
    return { success: false, message: "Cette note n’est pas une lettre Courrier." };
  }
  const address = fm.destinataire ?? (fm.modele === "note" ? fm.a : undefined);
  const recipient = typeof address === "string" ? address : Array.isArray(address)
    ? address.filter((line): line is string => typeof line === "string").join("\n") : "";
  const recipientName = submissionRecipient(fm);
  new NewCourrierModal(host.app, host, {
    templateKey: fm.modele,
    locale: resolveLetterLocale(fm.locale),
    folderPath: submission.folderPath,
    submissionProjectName: submission.title,
    editorialSubmission: submission.packet,
    sourceLetter: file,
    onCreated: submission.onCreated,
    ...(keepRecipient ? { recipient: recipient || recipientName, recipientName } : {}),
  }).open();
  return { success: true };
}

export async function prepareSubmissionFromLetter(host: ApiHost, data: SubmissionLetterData): Promise<PrepareSubmissionFromLetterResult> {
  try {
    const edition = tryNormalizeSafeVaultPath(data.editionFolderPath);
    const resolved = await submissionFile(host, data.filePath);
    if (!resolved || resolved.file.extension !== "md" || !edition || !resolved.file.path.startsWith(edition + "/")) {
      throw new Error("La lettre n’est pas disponible dans le dossier éditorial de ce projet.");
    }
    const { file, fm } = resolved;
    const submissions = resolveSubmissionFolderPath(edition);
    if (file.parent?.parent?.path === submissions && submissionRecord(file.parent) === file && isKnownTemplateKey(fm.modele)) {
      return { success: true, path: file.path };
    }
    const directories = file.path.slice(edition.length + 1).split("/").slice(0, -1);
    if (directories.some(name => name.startsWith(".") || ["Soumissions", "Versions envoyées", "Dossier à envoyer", "Exports"].includes(name))) {
      throw new Error("Sélectionnez une lettre source du dossier éditorial ou une lettre suivie dans Soumissions.");
    }
    const title = data.titre.trim();
    const packet = data.editorialSubmission;
    if (!title || packet.withoutLetter || !editorialSubmission({ dossier_editorial: packet.plan, dossier_attendu: packet.expected })) {
      throw new Error("La configuration du dossier est invalide.");
    }
    return openSubmissionCopy(host, file, fm, { title, folderPath: submissions, packet, onCreated: data.onCreated }, true);
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function exportSubmissionDocx(host: ApiHost, filePath: string): Promise<ExportDocxResult> {
  const resolved = await submissionFile(host, filePath);
  if (!resolved || resolved.fm.sans_lettre === true) return { success: false, message: "Lettre de soumission introuvable." };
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

export async function openSubmissionPacket(host: ApiHost, filePath: string): Promise<{ success: boolean; message?: string }> {
  try {
    const resolved = await submissionFile(host, filePath);
    if (!resolved) return { success: false, message: "Lettre de soumission introuvable." };
    await openEditorialSubmission(host.app, host.settings, resolved.file, resolved.fm);
    return { success: true };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function duplicateSubmission(host: ApiHost, filePath: string): Promise<CreateSubmissionDraftResult> {
  try {
    const resolved = await submissionFile(host, filePath);
    const data = resolved && editorialSubmission(resolved.fm);
    const parent = resolved?.file.parent?.parent;
    if (!resolved || !data || parent?.name !== "Soumissions" || !parent.parent) {
      return { success: false, message: "Configuration de la soumission introuvable." };
    }
    const plan = submissionPlan(resolved.file, resolved.fm, data.plan);
    const title = nonEmptyString(resolved.fm.projet) ?? data.plan.name;
    if (!data.withoutLetter && !plan.letterSource) {
      return openSubmissionCopy(host, resolved.file, resolved.fm, {
        title, folderPath: parent.path, packet: { ...data, plan },
      }, false);
    }
    const api = feuilletsPacketApi(host.app);
    if (plan.letterSource && !api?.readLetterSource) throw new Error("Activez Feuillets pour relire le modèle de lettre.");
    const initialBody = data.withoutLetter ? undefined : await api?.readLetterSource(plan);
    return createSubmissionDraft(host, {
      titre: title,
      editionFolderPath: parent.parent.path,
      editorialSubmission: { ...data, plan },
      initialBody,
      sender: nonEmptyString(resolved.fm.expediteur),
    });
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : String(error) };
  }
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
  const withoutLetter = data.editorialSubmission?.withoutLetter === true;
  new NewCourrierModal(host.app, host, {
    templateKey: "commercial",
    title: `Soumission — ${data.titre.trim()}`,
    objet: buildSubmissionSubject(data, initialLocale),
    initialBody: withoutLetter ? undefined : data.initialBody ?? buildSubmissionBody(data, initialLocale),
    submissionBodyForLocale: data.initialBody !== undefined ? undefined : (locale) => buildSubmissionBody(data, locale),
    editorialSubmission: data.editorialSubmission,
    onCreated: data.onCreated,
    sender: data.sender,
    submissionSubjectForLocale: (locale) => buildSubmissionSubject(data, locale),
    folderPath,
    submissionProjectName: data.titre.trim(),
    modelOrigin: withoutLetter ? undefined : data.initialBody !== undefined ? "Lettre d’accompagnement du projet" : "Modèle intégré par défaut",
    pieceJointes: data.pieceJointes,
    exportManuscritDocx: data.exportManuscritDocx,
    exportEditorialDocumentDocx: data.exportEditorialDocumentDocx,
  }).open();

  return { success: true };
}
