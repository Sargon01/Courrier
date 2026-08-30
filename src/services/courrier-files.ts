import { stringifyYaml, TFile, type App } from "obsidian";
import { TEMPLATES } from "../constants.js";
import { extractBody } from "../utils/frontmatter.js";
import { nextChronoRef, type ChronoHost } from "./chrono.js";
import { resolveExportPath, resolveFolderPath, sanitizeFileBaseName } from "../export/export-path.js";
import { normalizeSafeVaultPath, tryNormalizeSafeVaultPath } from "../utils/vault-path.js";
import { resolveLetterLocale } from "./letter-locale.js";
import type { CourrierFrontmatter, NewCourrierInput, TemplateKey } from "../types.js";

export type CreateCourrierResult =
  | { success: true; file: TFile; ref: string }
  | { success: false; message: string; existingPath?: string };

/** Crée le dossier de destination s'il est absent — même logique à deux
 * lignes que `ensureContactsFolder` (Lot 3), mais générique (n'importe
 * quel chemin, pas seulement `settings.contactsFolder`). Volontairement
 * une petite fonction séparée plutôt qu'une réutilisation forcée de
 * `ensureContactsFolder`, qui reste spécifique aux contacts et n'est pas
 * touchée par ce lot (voir RECONSTRUCTION_PLAN.md, Lot 8 : "ne pas
 * appeler encore ensureContactsFolder() sauf nécessité réelle"). */
async function ensureFolder(app: App, path: string): Promise<string> {
  const normalized = normalizeSafeVaultPath(path);
  if (!normalized) return "";
  if (!app.vault.getAbstractFileByPath(normalized)) {
    await app.vault.createFolder(normalized);
  }
  return normalized;
}

/** Copie chaque pièce jointe sélectionnée dans le dossier demandé. Pour une
 * soumission, ce dossier est directement `Dossier à envoyer` : aucune
 * arborescence factice « Pièces jointes - … » ne doit s'intercaler entre
 * le paquet et les fichiers réellement envoyés. Les créations ordinaires
 * conservent leur dossier dédié historique. Les pièces
 * jointes n'étaient jusqu'ici que RÉFÉRENCÉES à leur emplacement
 * d'origine, dispersé dans le projet — jamais copiées). Le courrier créé
 * référence désormais ces copies, jamais les originaux : si le fichier
 * source est ensuite déplacé, renommé ou supprimé ailleurs dans le
 * projet, la soumission reste intacte et autonome.
 *
 * Sous-dossier nommé d'après le courrier lui-même
 * (`<baseName> - Pièces jointes`, voisin du fichier .md, sous le même
 * `folderPath`) : chaque soumission a ainsi son propre dossier de pièces
 * jointes, jamais partagé avec une autre. Copie non destructrice
 * (`resolveExportPath`, Lot 5) — jamais d'écrasement, y compris si deux
 * pièces jointes source portent le même nom de fichier. Une source
 * introuvable est simplement ignorée (silencieuse), jamais bloquante :
 * l'utilisatrice a pu cocher un document depuis supprimé entre la
 * détection et la confirmation. */
async function copyPieceJointes(
  app: App,
  folderPath: string,
  baseName: string | null,
  sourcePaths: string[],
  exportEditorialDocumentDocx?: NewCourrierInput["exportEditorialDocumentDocx"]
): Promise<string[]> {
  if (sourcePaths.length === 0) return [];

  const destination = baseName ? resolveFolderPath(app, folderPath, `${baseName} - Pièces jointes`) : normalizeSafeVaultPath(folderPath);
  await ensureFolder(app, destination);

  const copiedPaths: string[] = [];
  for (const sourcePath of sourcePaths) {
    const normalizedSource = tryNormalizeSafeVaultPath(sourcePath);
    if (normalizedSource === null) continue;
    const sourceFile = app.vault.getAbstractFileByPath(normalizedSource);
    if (!(sourceFile instanceof TFile)) continue;
    if (exportEditorialDocumentDocx && sourceFile.extension === "md") {
      const exportedPath = await exportEditorialDocumentDocx(sourceFile.path, destination, sourceFile.basename);
      const normalizedExportedPath = exportedPath ? tryNormalizeSafeVaultPath(exportedPath) : null;
      if (normalizedExportedPath) copiedPaths.push(normalizedExportedPath);
      continue;
    }
    const targetPath = resolveExportPath(app, destination, sourceFile.basename, sourceFile.extension);
    await app.vault.copy(sourceFile, targetPath);
    copiedPaths.push(targetPath);
  }
  return copiedPaths;
}

/** Nom lisible et stable pour le dossier d'une soumission. Le destinataire
 * reste fourni par l'utilisatrice : aucun éditeur n'est jamais deviné. */
function submissionFolderName(projectName: string, recipientName: string): string {
  return sanitizeFileBaseName(`${projectName} - ${recipientName}`, "Soumission");
}

/** Lit le corps d'un modèle de texte pour servir de contenu initial —
 * silencieux par conception (chaîne vide) si le chemin est absent, le
 * fichier introuvable, ou la lecture échoue : un modèle manquant ou
 * illisible ne doit jamais empêcher la création du courrier, seulement
 * laisser un corps minimal à la place (voir RECONSTRUCTION_PLAN.md, Lot 8,
 * "modèle absent ou illisible géré proprement"). Réutilise `extractBody`
 * (Lot 2) — aucune nouvelle logique d'extraction de corps. */
async function resolveTemplateBody(app: App, templatePath: string): Promise<string> {
  const normalized = tryNormalizeSafeVaultPath(templatePath);
  if (!normalized) return "";
  const file = app.vault.getAbstractFileByPath(normalized);
  if (!(file instanceof TFile)) return "";
  try {
    const content = await app.vault.read(file);
    return extractBody(content);
  } catch {
    return "";
  }
}

/** Crée un nouveau courrier — reconstruit à partir de `createNewCourrier`
 * (reference/main.js lignes 1135-1159), enrichi des champs collectés par
 * la modale du Lot 8 (destinataire, objet, date, référence, dossier,
 * modèle), puis de l'expéditeur au Lot 13 — voir `NewCourrierInput`. Ces
 * champs restent tous des clés déjà connues du contrat d'origine (voir
 * INVENTORY.md §2/§3) : `modele`, `id`, `date`, `objet`, `expediteur`,
 * `destinataire`, `ref`, `suivi.statut`, `created`, `updated` — aucune
 * n'est nouvelle, contrairement à l'original qui laissait `expediteur`/
 * `destinataire` toujours vides à la création.
 *
 * Nom de fichier et non-écrasement délégués à `resolveExportPath` (Lot 5,
 * `export-path.ts`) — même politique de suffixe `-1`, `-2`… que l'export
 * DOCX, aucune logique de collision dupliquée. Référence chrono déléguée à
 * `nextChronoRef` (Lot 3) si le gabarit la prévoit et qu'aucune référence
 * manuelle n'a été saisie. */
export async function createNewCourrier(app: App, host: ChronoHost, input: NewCourrierInput): Promise<CreateCourrierResult> {
  try {
    const initialFolderPath = normalizeSafeVaultPath(input.folderPath);
    const locale = resolveLetterLocale(input.locale);
    const templateKey: TemplateKey = input.templateKey in TEMPLATES ? input.templateKey : "administratif";
    const template = TEMPLATES[templateKey];

    let ref = input.ref.trim();
    if (!ref && template.fields.includes("ref")) {
      ref = await nextChronoRef(host);
    }

    const today = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const nowIso = new Date().toISOString();

    let folderPath = initialFolderPath;
    let packageFolderPath: string | undefined;
    if (input.submissionProjectName?.trim()) {
      if (!folderPath) {
        return { success: false, message: "Dossier Edition introuvable — aucune soumission n'a été créée." };
      }
      const recipientName = input.submissionRecipientName?.trim()
        || input.destinataire.split("\n").map((line) => line.trim()).find(Boolean)
        || "";
      if (!recipientName) {
        return { success: false, message: "Destinataire obligatoire — aucun dossier de soumission n'a été créé." };
      }
      await ensureFolder(app, folderPath);
      const exactFolder = normalizeSafeVaultPath(`${folderPath}/${submissionFolderName(input.submissionProjectName.trim(), recipientName)}`);
      const existing = app.vault.getAbstractFileByPath(exactFolder);
      if (existing && !input.forceNewSubmission) {
        return {
          success: false,
          message: "Une soumission existe déjà pour ce projet et ce destinataire.",
          existingPath: `${exactFolder}/Lettre.md`,
        };
      }
      const submissionFolder = existing ? resolveFolderPath(app, folderPath, submissionFolderName(input.submissionProjectName.trim(), recipientName)) : exactFolder;
      await ensureFolder(app, submissionFolder);
      folderPath = submissionFolder;
      packageFolderPath = normalizeSafeVaultPath(`${submissionFolder}/Dossier à envoyer`);
      await ensureFolder(app, packageFolderPath);
    }
    await ensureFolder(app, folderPath);

    // Nom proposé à partir du titre, sinon de l'objet, sinon du
    // destinataire, sinon un repli horodaté — jamais vide (voir
    // RECONSTRUCTION_PLAN.md, Lot 8, "interdire les noms vides") ; le
    // nettoyage des caractères interdits est fait par `resolveExportPath`
    // (via `sanitizeFileBaseName`, Lot 5), pas dupliqué ici. Calculé AVANT
    // la frontmatter (Lot 14D) : `copyPieceJointes` a besoin du nom déjà
    // résolu du courrier pour nommer son propre sous-dossier de pièces
    // jointes.
    const baseName = input.submissionProjectName ? "Lettre" : input.title.trim() || input.objet.trim() || input.destinataire.trim() || `Courrier-${Date.now()}`;
    const path = resolveExportPath(app, folderPath, baseName, "md");

    // Les pièces jointes sélectionnées (Lot 14C/14D) sont copiées dans un
    // sous-dossier propre à cette soumission — le courrier référence ces
    // copies, jamais les originaux dispersés dans le projet (voir
    // `copyPieceJointes`).
    const copiedPieceJointes = packageFolderPath
      ? await copyPieceJointes(app, packageFolderPath, null, input.pieceJointes ?? [], input.exportEditorialDocumentDocx)
      : await copyPieceJointes(app, folderPath, baseName, input.pieceJointes ?? []);
    if (packageFolderPath && input.exportManuscritDocx) {
      const manuscriptPath = await input.exportManuscritDocx(packageFolderPath, `Manuscrit - ${input.submissionProjectName}`);
      const normalizedManuscriptPath = manuscriptPath ? tryNormalizeSafeVaultPath(manuscriptPath) : null;
      if (normalizedManuscriptPath && !copiedPieceJointes.includes(normalizedManuscriptPath)) {
        copiedPieceJointes.unshift(normalizedManuscriptPath);
      }
    }

    const fm: CourrierFrontmatter = {
      modele: templateKey,
      locale,
      id: `crr-${Date.now()}`,
      date: input.date.trim() || today,
      objet: input.objet.trim(),
      suivi: { statut: "Brouillon", ...(input.dateRelance ? { date_relance: input.dateRelance } : {}) },
      created: nowIso,
      updated: nowIso,
    };
    if (ref) fm.ref = ref;
    if (input.expediteur.trim()) fm.expediteur = input.expediteur.trim();
    if (input.destinataire.trim()) fm.destinataire = input.destinataire.trim();
    if (copiedPieceJointes.length > 0) fm.pj = copiedPieceJointes;
    if (packageFolderPath) fm.dossier_a_envoyer = packageFolderPath;
    if (input.submissionProjectName) fm.projet = input.submissionProjectName.trim();
    if (input.submissionProjectName) {
      fm.destinataire_nom = input.submissionRecipientName?.trim()
        || input.destinataire.split("\n").map((line) => line.trim()).find(Boolean)
        || "";
    }
    if (input.modelOrigin) fm.modele_origine = input.modelOrigin;

    const yaml = stringifyYaml(fm);
    // `initialBody` (Lot 14B) : corps déjà préparé par l'appelante (ex.
    // `createSubmissionDraft`, voir `api.ts`) — prioritaire sur un modèle
    // de texte choisi dans le dossier configuré, jamais les deux à la
    // fois : soit on part d'un modèle existant (`templatePath`), soit d'un
    // corps déjà construit par le code appelant, jamais une fusion des
    // deux qui n'aurait pas de sens.
    const templateBody = input.templatePath ? await resolveTemplateBody(app, input.templatePath) : (input.initialBody ?? "");
    const content = `---\n${yaml}---\n\n${templateBody}`;

    const file = await app.vault.create(path, content);
    return { success: true, file, ref };
  } catch (err) {
    console.error(err);
    const message = `Erreur de création du courrier : ${err instanceof Error ? err.message : String(err)}`;
    return { success: false, message };
  }
}
