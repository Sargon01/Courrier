import { editorialSubmission, missingPacketFiles, submissionDestination } from "./editorial-packet.js";
import { Notice, TFile, TFolder, type App } from "obsidian";
import { resolveExportPath, resolveFolderPath } from "../export/export-path.js";
import type { CourrierFrontmatter } from "../types.js";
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
  await app.fileManager.processFrontMatter(file, (fm: CourrierFrontmatter) => {
    const current = getPieceJointes(fm);
    if (!current.includes(normalized)) current.push(normalized);
    fm.pj = current;
    fm.updated = new Date().toISOString();
  });
}

/** Retire une pièce jointe — action explicite uniquement (bouton "Retirer"
 * du panneau). Supprime la clé entière plutôt que de laisser une liste
 * vide, même convention que `setSuiviField` (Lot 2) pour les valeurs
 * vides. */
export async function removePieceJointe(app: App, file: TFile, path: string): Promise<void> {
  const normalized = tryNormalizeSafeVaultPath(path.trim());
  if (!normalized) return;
  await app.fileManager.processFrontMatter(file, (fm: CourrierFrontmatter) => {
    const remaining = getPieceJointes(fm).filter((p) => p !== normalized);
    if (remaining.length > 0) fm.pj = remaining;
    else delete fm.pj;
    fm.updated = new Date().toISOString();
  });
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

/** Copie un dossier de paquet sans dépendre de l'adaptateur disque : les
 * copies restent dans le coffre Obsidian et chaque collision reçoit un
 * suffixe. */
async function copyFolderContents(app: App, source: TFolder, destination: string): Promise<void> {
  for (const child of source.children) {
    if (child instanceof TFile) {
      await app.vault.copy(child, resolveExportPath(app, destination, child.basename, child.extension));
    } else if (child instanceof TFolder) {
      const target = resolveFolderPath(app, destination, child.name);
      await app.vault.createFolder(target);
      await copyFolderContents(app, child, target);
    }
  }
}

/** « Marquer comme envoyé » (Lot 14C, restructuré au Lot 14D) — fige la
 * liste de pièces jointes (en pratique : le statut passe à "Envoyé", qui
 * désactive déjà l'ajout/retrait de pièces jointes dans le panneau, voir
 * `courrier-panel-view.ts` — pas de nouvelle clé YAML rien que pour ce
 * gel), puis copie le courrier ET ses pièces jointes dans
 * `.../Versions envoyées` (jamais un déplacement : le brouillon original
 * reste dans `Soumissions`).
 *
 * Chaque envoi obtient son PROPRE sous-dossier dans "Versions envoyées"
 * (nommé d'après le courrier, via `resolveFolderPath` — non destructeur :
 * un renvoi après correction n'écrase jamais un envoi précédent), avec à
 * l'intérieur la lettre copiée et un sous-dossier "Pièces jointes" dédié.
 * Correctif Lot 14D : la version précédente déposait la lettre et toutes
 * les pièces jointes à plat, côte à côte, dans "Versions envoyées" — cette
 * structure sépare désormais clairement sources (toujours dans
 * "Soumissions"/ailleurs, jamais déplacées), pièces jointes copiées et
 * fichier exporté (la lettre). Une pièce jointe déjà introuvable dans le
 * coffre est simplement ignorée, jamais bloquante. */
const archiving = new WeakSet<TFile>();

export async function markSubmissionAsSent(
  app: App,
  file: TFile,
  fm: CourrierFrontmatter,
  dates: { dateEnvoi?: string; dateRelance?: string } = {}
): Promise<MarkAsSentResult> {
  if (archiving.has(file)) return { success: false, message: "L’archivage de cette lettre est déjà en cours." };
  archiving.add(file);
  let stagedFolder: TFolder | undefined;
  try {
    const data = editorialSubmission(fm);
    if (fm.dossier_editorial && !data) return { success: false, message: "Configuration de dossier invalide." };
    if (data && (fm.dossier_archive || fm.suivi?.statut === "Envoyé")) return { success: false, message: "Cette soumission est déjà archivée." };
    const dossier = data ? submissionDestination(app, file, fm) : null;
    if (data) {
      const missing = missingPacketFiles(dossier, data.expected);
      if (missing.length) return { success: false, message: `Fichiers à intégrer · ${missing.join(", ")}` };
    }
    if (!data && typeof fm.dossier_a_envoyer === "string") {
      const missing = getPieceJointes(fm).filter(path => !(app.vault.getAbstractFileByPath(path) instanceof TFile));
      if (missing.length) return { success: false, message: `Pièces jointes introuvables · ${missing.join(", ")}` };
    }
    const versionsRoot = normalizeSafeVaultPath(resolveVersionsEnvoyeesFolder(file.path));
    if (!app.vault.getAbstractFileByPath(versionsRoot)) {
      await app.vault.createFolder(versionsRoot);
    }

    const parentPath = file.parent?.path ?? "";
    const isNestedSubmission = /(^|\/)Soumissions\/.+/.test(parentPath);
    const submissionName = isNestedSubmission
      ? (file.parent?.name || file.basename)
      : file.basename;
    const submissionFolder = resolveFolderPath(app, versionsRoot, submissionName);
    stagedFolder = await app.vault.createFolder(submissionFolder);

    const targetLetterPath = resolveExportPath(app, submissionFolder, fm.sans_lettre === true ? "Soumission" : isNestedSubmission ? "Lettre" : file.basename, "md");
    const archivedLetter = await app.vault.copy(file, targetLetterPath);

    const packagePathRaw = typeof fm.dossier_a_envoyer === "string" ? fm.dossier_a_envoyer : "";
    const packagePath = packagePathRaw ? tryNormalizeSafeVaultPath(packagePathRaw) : null;
    const packageFolder = data ? dossier : (packagePath ? app.vault.getAbstractFileByPath(packagePath) : null);
    if (packageFolder instanceof TFolder) {
      const sentPackage = normalizeSafeVaultPath(`${submissionFolder}/Dossier à envoyer`);
      await app.vault.createFolder(sentPackage);
      await copyFolderContents(app, packageFolder, sentPackage);
      if (data) {
        await app.fileManager.processFrontMatter(archivedLetter, (snapshot: CourrierFrontmatter) => {
          snapshot.dossier_a_envoyer = sentPackage;
          snapshot.suivi = {
            ...snapshot.suivi, statut: "Envoyé", date_envoi: dates.dateEnvoi || new Date().toISOString().slice(0, 10),
            ...(dates.dateRelance ? { date_relance: dates.dateRelance } : {}),
          };
        });
      }
    }

    const pieceJointes = getPieceJointes(fm);
    // Les soumissions récentes ont déjà été copiées intégralement depuis
    // leur paquet ci-dessus ; ne pas recréer un faux « Pièces jointes »
    // dans l'archive. Ce repli préserve seulement les anciens courriers.
    if (!packagePathRaw && pieceJointes.length > 0) {
      const pjFolder = resolveFolderPath(app, submissionFolder, "Pièces jointes");
      await app.vault.createFolder(pjFolder);
      for (const pjPath of pieceJointes) {
        const pjFile = app.vault.getAbstractFileByPath(pjPath);
        if (!(pjFile instanceof TFile)) continue;
        const targetPjPath = resolveExportPath(app, pjFolder, pjFile.basename, pjFile.extension);
        await app.vault.copy(pjFile, targetPjPath);
      }
    }

    await app.fileManager.processFrontMatter(file, (fm2: CourrierFrontmatter) => {
      if (!fm2.suivi) fm2.suivi = {};
      fm2.suivi.statut = "Envoyé";
      if (data) fm2.dossier_archive = submissionFolder;
      fm2.suivi.date_envoi = dates.dateEnvoi || new Date().toISOString().slice(0, 10);
      if (dates.dateRelance) fm2.suivi.date_relance = dates.dateRelance;
      fm2.updated = new Date().toISOString();
    });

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
    archiving.delete(file);
  }
}
