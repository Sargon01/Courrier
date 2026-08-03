import { parseYaml, type App, type TFile } from "obsidian";
import type { CourrierFrontmatter } from "../types.js";

/** Réplique `String(value).trim() === ''` (le test de "valeur vide" de
 * l'original) sans déclencher `no-base-to-string` : narrowing réel pour
 * les types usuels, repli documenté et explicitement toléré pour tout
 * autre type — jamais atteint par les appelants actuels du plugin, qui ne
 * passent que des chaînes ou `undefined` à `setSuiviField`. */
function isBlankValue(value: unknown): boolean {
  if (value === undefined) return true;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim() === "";
  }
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- repli fidèle à la coercition JS de l'original, jamais atteint en pratique
  return String(value).trim() === "";
}

/** Lit un champ de suivi, avec repli sur l'ancien emplacement à la racine
 * — port fidèle de `getSuiviField` (reference/main.js lignes 77-80).
 *
 * Compatibilité anciennes données : avant l'introduction du sous-objet
 * `suivi`, ces champs (statut, date_relance, etc.) vivaient directement à
 * la racine de la frontmatter. Cette fonction lit `suivi.<key>` en
 * priorité, et retombe sur `fm[key]` si absent — sans jamais migrer ni
 * modifier le fichier elle-même (lecture seule, voir `setSuiviField` pour
 * l'écriture qui, elle, nettoie l'ancien emplacement). */
export function getSuiviField(fm: CourrierFrontmatter, key: string): unknown {
  const suivi = fm.suivi;
  if (suivi && suivi[key] !== undefined) return suivi[key];
  return fm[key];
}

/** Écrit un champ dans le sous-objet `suivi`, en nettoyant tout doublon à
 * l'ancien emplacement (racine) — port fidèle de `setSuiviField`
 * (reference/main.js lignes 82-90).
 *
 * Toujours écrit sous `suivi.<key>` désormais, jamais à la racine — voir
 * `getSuiviField` pour la lecture compatible avec les anciennes données qui
 * pourraient encore avoir ce champ à la racine. Une valeur vide/absente
 * supprime la clé plutôt que d'y stocker une chaîne vide (comportement
 * d'origine). N'importe quelle autre propriété de la frontmatter — connue
 * ou non de ce plugin — reste intacte : `processFrontMatter` ne mute que
 * l'objet passé au callback, jamais le corps Markdown du fichier. */
export async function setSuiviField(app: App, file: TFile, key: string, value: unknown): Promise<void> {
  await app.fileManager.processFrontMatter(file, (fm: CourrierFrontmatter) => {
    if (!fm.suivi) fm.suivi = {};
    const suivi = fm.suivi;
    if (!isBlankValue(value)) suivi[key] = value;
    else delete suivi[key];
    delete fm[key];
    if (Object.keys(fm.suivi).length === 0) delete fm.suivi;
    fm.updated = new Date().toISOString();
  });
}

/** Écrit un champ à la racine de la frontmatter — port fidèle de
 * `updateField` (reference/main.js lignes 92-97). Réservé aux champs
 * "de contenu" du courrier (objet, lieu, expéditeur…), jamais aux champs
 * de suivi (voir `setSuiviField`). Une valeur vide supprime la clé plutôt
 * que d'y stocker une chaîne vide. */
export async function updateField(app: App, file: TFile, key: string, value: string): Promise<void> {
  await app.fileManager.processFrontMatter(file, (fm: CourrierFrontmatter) => {
    if (value && value.trim() !== "") fm[key] = value.trim();
    else delete fm[key];
    fm.updated = new Date().toISOString();
  });
}

/** Repli de lecture quand le cache de métadonnées d'Obsidian n'est pas
 * disponible — port fidèle de `extractFrontmatter`
 * (reference/main.js lignes 1416-1419, méthode de `CourrierPlugin` ne
 * référençant jamais `this`, portée ici en fonction pure).
 *
 * Un YAML invalide ou l'absence de bloc frontmatter renvoient tous deux un
 * objet vide plutôt que de lever — jamais utilisé pour écrire, seulement
 * comme repli de lecture (l'écriture passe toujours par
 * `processFrontMatter`, qui gère lui-même le YAML invalide via l'API
 * Obsidian). */
export function extractFrontmatter(content: string): CourrierFrontmatter {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  try {
    const parsed: unknown = parseYaml(match[1]);
    return (parsed && typeof parsed === "object" ? parsed : {}) as CourrierFrontmatter;
  } catch {
    return {};
  }
}

/** Repli de lecture du corps (hors frontmatter) — port fidèle de
 * `extractBody` (reference/main.js ligne 1420, même origine que
 * `extractFrontmatter` ci-dessus). Le `.trim()` fait partie du
 * comportement d'origine : les espaces/retours à la ligne en tête et en
 * fin de corps ne sont pas préservés par cette fonction — c'est un repli
 * de LECTURE, pas le chemin d'écriture (`setSuiviField`/`updateField`, qui
 * eux ne touchent jamais un seul octet du corps). */
export function extractBody(content: string): string {
  return content.replace(/^---\r?\n[\s\S]*?\r?\n---/, "").trim();
}
