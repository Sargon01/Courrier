import { normalizePath, type App } from "obsidian";

/** Levée par `assertSafeVaultPath` — jamais rattrapée silencieusement,
 * toujours propagée jusqu'à l'orchestrateur d'export qui la transforme en
 * message utilisateur clair (voir `docx-export.ts`). */
export class UnsafeExportPathError extends Error {}

/** Nettoie un nom de fichier proposé — mêmes règles que
 * `saveContactToFile` (Lot 3) : caractères interdits du système de
 * fichiers remplacés par `-`, espaces de bord retirés. Un nom vide (ou
 * réduit à rien après nettoyage) retombe sur `fallback` plutôt que de
 * produire un fichier sans nom. */
export function sanitizeFileBaseName(name: string, fallback = "Courrier"): string {
  const cleaned = (name || "").replace(/[\\/:*?"<>|]/g, "-").trim();
  return cleaned || fallback;
}

/** Vérifie qu'un chemin reste strictement à l'intérieur du coffre — rejette
 * tout segment `..` (traversée de répertoire, où qu'il apparaisse dans le
 * chemin), tout chemin absolu POSIX (`/...`) et toute lettre de lecteur
 * Windows (`C:\...`). `normalizePath` (API publique Obsidian) ne fait que
 * de la normalisation de séparateurs/Unicode — elle ne résout ni ne
 * rejette `..`, cette fonction complète donc ce que l'API ne garantit
 * pas. Lève `UnsafeExportPathError` plutôt que de renvoyer un booléen :
 * un chemin dangereux ne doit jamais être silencieusement corrigé ou
 * ignoré. */
export function assertSafeVaultPath(path: string): string {
  // Vérifiés sur le chemin BRUT, avant normalisation : `normalizePath`
  // (comportement documenté d'Obsidian) retire lui-même le `/` de tête,
  // donc un test après normalisation ne détecterait jamais un chemin
  // absolu POSIX qu'on lui aurait explicitement passé.
  if (path.startsWith("/") || path.startsWith("\\") || /^[a-zA-Z]:/.test(path)) {
    throw new UnsafeExportPathError(`Chemin d'export invalide (hors du coffre) : "${path}"`);
  }
  const normalized = normalizePath(path);
  // `..` en revanche : `normalizePath` ne le résout ni ne le supprime, il
  // survit intact à la normalisation — le vérifier après est fiable.
  if (normalized.split("/").includes("..")) {
    throw new UnsafeExportPathError(`Chemin d'export invalide (hors du coffre) : "${path}"`);
  }
  return normalized;
}

/** Calcule un chemin d'export libre dans le coffre, sans jamais écraser un
 * fichier déjà présent — même stratégie de suffixe incrémental que
 * `saveContactToFile`/`createNewCourrier` (Lot 3) : `Nom.docx`,
 * `Nom-1.docx`, `Nom-2.docx`, … Écart assumé avec l'original (voir
 * RECONSTRUCTION_PLAN.md, Lot 5) : `exportCourrierDocx` dans
 * `reference/main.js` écrasait silencieusement un export existant du même
 * nom (`adapter.writeBinary` sans vérification) ; ce comportement est
 * désormais explicite et non destructeur, sur demande explicite pour ce
 * lot. Chaque chemin candidat est validé par `assertSafeVaultPath` avant
 * d'être retourné ou testé. */
export function resolveExportPath(app: App, folderPath: string, baseName: string, extension: string): string {
  const safeBase = sanitizeFileBaseName(baseName);
  let fileName = `${safeBase}.${extension}`;
  let path = assertSafeVaultPath(folderPath ? `${folderPath}/${fileName}` : fileName);
  let counter = 1;
  while (app.vault.getAbstractFileByPath(path)) {
    fileName = `${safeBase}-${counter}.${extension}`;
    path = assertSafeVaultPath(folderPath ? `${folderPath}/${fileName}` : fileName);
    counter++;
  }
  return path;
}

/** Chemin de DOSSIER non destructeur — même principe que `resolveExportPath`
 * ci-dessus mais sans extension : jamais de collision avec un dossier déjà
 * existant sous ce nom (`Nom`, `Nom-1`, `Nom-2`, …). Partagé entre
 * `createNewCourrier` (sous-dossier de pièces jointes du brouillon) et
 * `markSubmissionAsSent` (sous-dossier par soumission dans "Versions
 * envoyées") plutôt que dupliqué dans chacun. */
export function resolveFolderPath(app: App, parentPath: string, baseName: string): string {
  const safeBase = sanitizeFileBaseName(baseName);
  let candidate = assertSafeVaultPath(parentPath ? `${parentPath}/${safeBase}` : safeBase);
  let counter = 1;
  while (app.vault.getAbstractFileByPath(candidate)) {
    candidate = assertSafeVaultPath(parentPath ? `${parentPath}/${safeBase}-${counter}` : `${safeBase}-${counter}`);
    counter++;
  }
  return candidate;
}
