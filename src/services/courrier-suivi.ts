import { Notice, type App, type TFile } from "obsidian";
import { getSuiviField, setSuiviField, extractFrontmatter } from "../utils/frontmatter.js";
import type { CourrierFrontmatter } from "../types.js";

export type SuiviUpdateResult = { success: true; changed: boolean } | { success: false; message: string };

async function readFrontmatterForSuivi(app: App, file: TFile): Promise<CourrierFrontmatter> {
  const cache = app.metadataCache.getFileCache(file);
  if (cache && cache.frontmatter) return cache.frontmatter;
  const rawContent = await app.vault.read(file);
  return extractFrontmatter(rawContent);
}

/** Service central de mise à jour du suivi (Lot 10) — seul point d'entrée
 * pour changer un statut ou une relance, utilisé aussi bien par le
 * panneau (Lot 7) que par le registre (Lot 9), pour ne jamais dupliquer
 * cette logique entre les deux (contrainte explicite de ce lot).
 *
 * Réutilise intégralement `getSuiviField`/`setSuiviField` (Lot 2) : aucune
 * nouvelle clé YAML, `suivi.statut`/`suivi.date_relance` restent la seule
 * structure d'écriture, `updated` est mis à jour automatiquement par
 * `setSuiviField` — pas de logique dupliquée ici pour ça non plus.
 *
 * Deux garanties structurelles, pas de simples bonnes intentions :
 *  - **refus propre sans courrier valide** : si la frontmatter n'a pas de
 *    champ `modele` (donc n'est pas reconnue comme un courrier — même
 *    critère que `buildCourrierIndex`, Lot 9), l'action échoue avec un
 *    message clair, `processFrontMatter` n'est jamais appelé ;
 *  - **aucune réécriture inutile** : si la valeur demandée est déjà celle
 *    en place, retourne `changed: false` sans jamais appeler
 *    `setSuiviField` — donc sans toucher `updated` ni le fichier. */
async function applySuiviValue(app: App, file: TFile, key: string, value: string): Promise<SuiviUpdateResult> {
  try {
    const fm = await readFrontmatterForSuivi(app, file);
    if (typeof fm.modele !== "string") {
      return { success: false, message: "Ce fichier n'est pas reconnu comme un courrier (aucun champ « modele »)." };
    }

    if (key === "statut" && value === "Envoyé" && fm.dossier_editorial && !fm.dossier_archive) {
      return { success: false, message: "Utilisez Marquer comme envoyé pour archiver les fichiers de cette soumission." };
    }
    const current = getSuiviField(fm, key);
    const currentStr = typeof current === "string" ? current : "";
    if (currentStr === value) {
      return { success: true, changed: false };
    }

    await setSuiviField(app, file, key, value);
    return { success: true, changed: true };
  } catch (err) {
    console.error(err);
    return { success: false, message: `Erreur de mise à jour du suivi : ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** Change le statut de suivi d'un courrier. */
export async function updateStatut(app: App, file: TFile, statut: string): Promise<SuiviUpdateResult> {
  const result = await applySuiviValue(app, file, "statut", statut);
  if (result.success) {
    new Notice(result.changed ? `Statut mis à jour : ${statut}` : `Le statut est déjà « ${statut} ».`);
  } else {
    new Notice(result.message);
  }
  return result;
}

/** Définit (ou modifie) la date de relance d'un courrier — même clé de
 * suivi que l'original (`date_relance`, voir INVENTORY.md §2), jamais
 * renommée. `date` au format `AAAA-MM-JJ` (valeur d'un `<input
 * type="date">`), cohérent avec le tri chronologique déjà en place dans le
 * registre (Lot 9). */
export async function setRelance(app: App, file: TFile, date: string): Promise<SuiviUpdateResult> {
  const result = await applySuiviValue(app, file, "date_relance", date);
  if (result.success) {
    new Notice(result.changed ? `Relance définie au ${date}.` : "Cette date de relance est déjà celle enregistrée.");
  } else {
    new Notice(result.message);
  }
  return result;
}

/** Supprime la relance d'un courrier — même mécanisme que `setRelance`
 * avec une valeur vide : `setSuiviField` (Lot 2) supprime la clé plutôt
 * que d'y stocker une chaîne vide. */
export async function clearRelance(app: App, file: TFile): Promise<SuiviUpdateResult> {
  const result = await applySuiviValue(app, file, "date_relance", "");
  if (result.success) {
    new Notice(result.changed ? "Relance supprimée." : "Aucune relance à supprimer.");
  } else {
    new Notice(result.message);
  }
  return result;
}
