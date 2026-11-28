import { editorialSubmission, isArchivedPath, isSent, missingPacketFiles, SUBMISSION_STAGING_PREFIX, submissionDestination } from "./editorial-packet.js";
import { isKnownTemplateKey } from "../constants.js";
import { Notice, stringifyYaml, TFile, TFolder, type App } from "obsidian";
import { resolveExportPath, resolveFolderPath } from "../export/export-path.js";
import type { CourrierFrontmatter } from "../types.js";
import { beginSubmissionArchive, extractFrontmatter, extractRawBody, getSuiviField, withSubmissionWrite } from "../utils/frontmatter.js";
import { normalizeSafeVaultPath, tryNormalizeSafeVaultPath } from "../utils/vault-path.js";

/** `fm.pj` (Lot 14C) — toujours une LISTE de chemins vault désormais,
 * écart assumé avec l'original (`pj` texte libre avec syntaxe `[[lien]]`,
 * voir INVENTORY.md/AUDIT-FIDELITE.md) : une vraie liste structurée permet
 * d'ajouter/retirer une pièce jointe individuellement depuis le panneau,
 * ce qu'un champ texte libre ne permet pas proprement. Une ancienne valeur
 * chaîne (courrier créé avant ce lot, ou via l'export DOCX historique) est
 * lue comme une liste à un seul élément — jamais perdue, jamais une
 * erreur. */
export function getPieceJointes(fm: CourrierFrontmatter): string[] {
  const value: unknown = fm.pj;
  const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return values
    .filter((v): v is string => typeof v === "string" && v.trim() !== "")
    .map((v) => tryNormalizeSafeVaultPath(v.trim()))
    .filter((v): v is string => v !== null && v !== "");
}

/** Ajoute une pièce jointe prévue — action explicite uniquement (bouton
 * "Ajouter" du panneau, ou chemins reçus de `createSubmissionDraft`,
 * Lot 14B/C) ; jamais de doublon. */
export async function addPieceJointe(app: App, file: TFile, path: string): Promise<void> {
  const normalized = tryNormalizeSafeVaultPath(path.trim());
  if (!normalized) return;
  await withSubmissionWrite(file, () => app.fileManager.processFrontMatter(file, (fm: CourrierFrontmatter) => {
    const current = getPieceJointes(fm);
    if (!current.includes(normalized)) current.push(normalized);
    fm.pj = current;
    fm.updated = new Date().toISOString();
  }));
}

/** Retire une pièce jointe — action explicite uniquement (bouton "Retirer"
 * du panneau). Supprime la clé entière plutôt que de laisser une liste
 * vide, même convention que `setSuiviField` (Lot 2) pour les valeurs
 * vides. */
export async function removePieceJointe(app: App, file: TFile, path: string): Promise<void> {
  const normalized = tryNormalizeSafeVaultPath(path.trim());
  if (!normalized) return;
  await withSubmissionWrite(file, () => app.fileManager.processFrontMatter(file, (fm: CourrierFrontmatter) => {
    const remaining = getPieceJointes(fm).filter((p) => p !== normalized);
    if (remaining.length > 0) fm.pj = remaining;
    else delete fm.pj;
    fm.updated = new Date().toISOString();
  }));
}

/** Dossier "Versions envoyées" à utiliser pour une soumission donnée —
 * voisin de "Soumissions" (là où `createSubmissionDraft`, Lot 14B, place
 * ses brouillons par défaut) si le courrier y vit encore ; sinon un
 * sous-dossier "Versions envoyées" juste à côté de lui, pour rester
 * cohérent même si l'utilisatrice a déplacé ou créé le courrier ailleurs
 * (le dossier de destination par défaut de la modale reste toujours
 * modifiable — voir `NewCourrierModal`, Lot 8). */
export function resolveVersionsEnvoyeesFolder(courrierPath: string): string {
  const parent = courrierPath.includes("/") ? courrierPath.slice(0, courrierPath.lastIndexOf("/")) : "";
  const nestedSoumissions = parent.lastIndexOf("/Soumissions/");
  if (nestedSoumissions >= 0) return `${parent.slice(0, nestedSoumissions)}/Versions envoyées`;
  const SOUMISSIONS_SUFFIX = "/Soumissions";
  if (parent.endsWith(SOUMISSIONS_SUFFIX)) {
    return `${parent.slice(0, -SOUMISSIONS_SUFFIX.length)}/Versions envoyées`;
  }
  if (parent === "Soumissions") return "Versions envoyées";
  return parent ? `${parent}/Versions envoyées` : "Versions envoyées";
}

export type MarkAsSentResult = { success: true; folder: string } | { success: false; message: string };

type ArchiveCopy = { source: TFile; target: TFile; path: string };

async function copyForArchive(app: App, source: TFile, path: string): Promise<ArchiveCopy> {
  const sourcePath = source.path;
  return { source, target: await app.vault.copy(source, path), path: sourcePath };
}

async function copyFolderContents(app: App, source: TFolder, destination: string, copies: ArchiveCopy[]): Promise<void> {
  for (const child of [...source.children]) {
    const path = normalizeSafeVaultPath(`${destination}/${child.name}`);
    if (child instanceof TFile) copies.push(await copyForArchive(app, child, path));
    else if (child instanceof TFolder) {
      await app.vault.createFolder(path);
      await copyFolderContents(app, child, path, copies);
    }
  }
}

function folderFiles(folder: TFolder): TFile[] {
  return folder.children.flatMap(child => child instanceof TFolder ? folderFiles(child) : child instanceof TFile ? [child] : []);
}

async function verifyCopies(app: App, copies: ArchiveCopy[]): Promise<void> {
  for (const { source, target, path } of copies) {
    const before = new Uint8Array(await app.vault.readBinary(source));
    const after = new Uint8Array(await app.vault.readBinary(target));
    if (app.vault.getAbstractFileByPath(path) !== source || app.vault.getAbstractFileByPath(target.path) !== target
      || before.length !== after.length || before.some((byte, index) => byte !== after[index])) {
      throw new Error(`La copie archivée ne correspond pas au fichier source · ${path}`);
    }
  }
}

function recordSent(fm: CourrierFrontmatter, dateEnvoi: string, dateRelance?: string): void {
  fm.suivi = { ...fm.suivi, statut: "Envoyé", date_envoi: dateEnvoi };
  if (dateRelance) fm.suivi.date_relance = dateRelance;
  else if (fm.suivi.date_relance === undefined) {
    const previous = getSuiviField(fm, "date_relance");
    if (previous !== undefined) fm.suivi.date_relance = previous;
  }
  delete fm.statut;
  delete fm.date_envoi;
  delete fm.date_relance;
  fm.updated = new Date().toISOString();
}

/** Publish only a verified snapshot. An interrupted copy stays next to the
 * draft, outside Versions envoyées. The original is checked again atomically
 * before the status and archive path are committed together. */
export async function markSubmissionAsSent(
  app: App,
  file: TFile,
  dates: { dateEnvoi?: string; dateRelance?: string } = {}
): Promise<MarkAsSentResult> {
  if (isArchivedPath(file.path)) return { success: false, message: "Cette soumission est déjà archivée." };
  const unlock = beginSubmissionArchive(file);
  if (!unlock) return { success: false, message: "Une écriture ou un archivage est déjà en cours pour cette soumission." };
  let stagedFolder: TFolder | undefined;
  try {
    const sourcePath = file.path;
    const raw = await app.vault.read(file);
    const fm = extractFrontmatter(raw);
    if (!isKnownTemplateKey(fm.modele)) return { success: false, message: "Fiche de soumission introuvable." };
    const data = editorialSubmission(fm);
    if (fm.dossier_editorial && !data) return { success: false, message: "Configuration de dossier invalide." };
    if (data && isSent(fm)) return { success: false, message: "Cette soumission est déjà archivée." };

    const packagePath = typeof fm.dossier_a_envoyer === "string" ? tryNormalizeSafeVaultPath(fm.dossier_a_envoyer) : null;
    const packet = data ? submissionDestination(app, file, fm) : (packagePath ? app.vault.getAbstractFileByPath(packagePath) : null);
    if (data) {
      const missing = missingPacketFiles(packet instanceof TFolder ? packet : null, data.expected);
      if (missing.length) return { success: false, message: `Fichiers à intégrer · ${missing.join(", ")}` };
    }
    const pieceJointes = getPieceJointes(fm);
    if (!data && typeof fm.dossier_a_envoyer === "string") {
      const missing = pieceJointes.filter(path => !(app.vault.getAbstractFileByPath(path) instanceof TFile));
      if (missing.length) return { success: false, message: `Pièces jointes introuvables · ${missing.join(", ")}` };
    }

    const archiveRoot = normalizeSafeVaultPath(resolveVersionsEnvoyeesFolder(sourcePath));
    const parentPath = file.parent?.path || sourcePath.slice(0, Math.max(0, sourcePath.lastIndexOf("/")));
    if (packet instanceof TFolder && (parentPath === packet.path || parentPath.startsWith(packet.path + "/"))) {
      throw new Error("Le dossier à envoyer contient la fiche de soumission.");
    }
    const nested = /(^|\/)Soumissions\/.+/.test(parentPath);
    const submissionName = (nested ? file.parent?.name : undefined) || file.basename;
    const letterName = fm.sans_lettre === true ? "Soumission" : nested ? "Lettre" : file.basename;
    const stagePath = normalizeSafeVaultPath([parentPath, `${SUBMISSION_STAGING_PREFIX}${crypto.randomUUID()}`].filter(Boolean).join("/"));
    stagedFolder = await app.vault.createFolder(stagePath);

    const letterCopy = await copyForArchive(app, file, resolveExportPath(app, stagePath, letterName, "md"));
    const attachments: ArchiveCopy[] = [];
    const packetCopies: ArchiveCopy[] = [];
    let sentPacket: TFolder | undefined;
    if (packet instanceof TFolder) {
      sentPacket = await app.vault.createFolder(`${stagePath}/Dossier à envoyer`);
      await copyFolderContents(app, packet, sentPacket.path, packetCopies);
    } else if (typeof fm.dossier_a_envoyer !== "string" && pieceJointes.length) {
      const folder = await app.vault.createFolder(`${stagePath}/Pièces jointes`);
      for (const path of pieceJointes) {
        const attachment = app.vault.getAbstractFileByPath(path);
        if (attachment instanceof TFile) attachments.push(await copyForArchive(app, attachment, resolveExportPath(app, folder.path, attachment.basename, attachment.extension)));
      }
    }

    if (!app.vault.getAbstractFileByPath(archiveRoot)) {
      try { await app.vault.createFolder(archiveRoot); }
      catch (error) { if (!(app.vault.getAbstractFileByPath(archiveRoot) instanceof TFolder)) throw error; }
    }
    const submissionFolder = resolveFolderPath(app, archiveRoot, submissionName);

    await verifyCopies(app, [letterCopy, ...attachments, ...packetCopies]);
    if (packet instanceof TFolder) {
      const current = folderFiles(packet);
      const copied = new Set(packetCopies.map(copy => copy.source));
      if (current.length !== copied.size || current.some(child => !copied.has(child))
        || (data && (missingPacketFiles(packet, data.expected).length || missingPacketFiles(sentPacket, data.expected).length))) {
        throw new Error("Le contenu du dossier à envoyer a changé pendant l’archivage.");
      }
    }

    const dateEnvoi = dates.dateEnvoi || new Date().toISOString().slice(0, 10);
    if (data) await app.fileManager.processFrontMatter(letterCopy.target, (snapshot: CourrierFrontmatter) => {
      snapshot.dossier_a_envoyer = `${submissionFolder}/Dossier à envoyer`;
      recordSent(snapshot, dateEnvoi, dates.dateRelance);
    });
    await app.vault.rename(stagedFolder, submissionFolder);
    await app.vault.process(file, current => {
      if (file.path !== sourcePath || current !== raw) throw new Error("La fiche de soumission a changé pendant l’archivage.");
      const next = extractFrontmatter(current);
      recordSent(next, dateEnvoi, dates.dateRelance);
      if (data) next.dossier_archive = submissionFolder;
      return `---\n${stringifyYaml(next)}---${extractRawBody(current)}`;
    });
    stagedFolder = undefined;

    new Notice(`Soumission marquée comme envoyée — copiée dans ${submissionFolder}.`);
    return { success: true, folder: submissionFolder };
  } catch (err) {
    if (stagedFolder) {
      try { await app.fileManager.trashFile(stagedFolder); }
      catch (cleanupError) { console.error(cleanupError); }
    }
    console.error(err);
    const message = `Erreur lors du marquage comme envoyé : ${err instanceof Error ? err.message : String(err)}`;
    new Notice(message);
    return { success: false, message };
  } finally {
    unlock();
  }
}
