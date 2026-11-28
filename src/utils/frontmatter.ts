import { parseYaml, type App, type TFile } from "obsidian";
import type { CourrierFrontmatter } from "../types.js";
import { STATUTS } from "../constants.js";

const archiveLocks = new WeakMap<TFile, Promise<void>>();
const activeWrites = new WeakMap<TFile, number>();

export function beginSubmissionArchive(file: TFile): (() => void) | undefined {
  if (archiveLocks.has(file) || activeWrites.has(file)) return undefined;
  let complete: () => void = () => {};
  archiveLocks.set(file, new Promise<void>(resolve => { complete = resolve; }));
  return () => {
    archiveLocks.delete(file);
    complete();
  };
}

export function waitForSubmissionArchive(file: TFile): Promise<void> | undefined {
  return archiveLocks.get(file);
}

export async function withSubmissionWrite<T>(file: TFile, write: () => Promise<T>): Promise<T> {
  if (archiveLocks.has(file)) throw new Error("L’archivage de cette soumission est en cours.");
  activeWrites.set(file, (activeWrites.get(file) ?? 0) + 1);
  try {
    return await write();
  } finally {
    const count = activeWrites.get(file) ?? 1;
    if (count === 1) activeWrites.delete(file);
    else activeWrites.set(file, count - 1);
  }
}

/** Détermine si une valeur simple doit être traitée comme vide. */
function isBlankValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value).trim() === "";
  }
  return false;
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

export function submissionStatus(fm: CourrierFrontmatter): string {
  const status = getSuiviField(fm, "statut");
  if (typeof status !== "string" || !status.trim()) return "Brouillon";
  const normalize = (value: string) => value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return STATUTS.find(value => normalize(value) === normalize(status)) ?? status.trim();
}

export function suiviDate(value: unknown): string | undefined {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value !== "string") return undefined;
  const date = /^(\d{4}-\d{2}-\d{2})(?:$|[T ]\d{2}:\d{2})/u.exec(value.trim())?.[1];
  return date ?? (value.trim() || undefined);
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
  await withSubmissionWrite(file, () => app.fileManager.processFrontMatter(file, (fm: CourrierFrontmatter) => {
    if (!fm.suivi) fm.suivi = {};
    const suivi = fm.suivi;
    if (!isBlankValue(value)) suivi[key] = value;
    else delete suivi[key];
    delete fm[key];
    if (Object.keys(fm.suivi).length === 0) delete fm.suivi;
    fm.updated = new Date().toISOString();
  }));
}

/** Écrit un champ à la racine de la frontmatter — port fidèle de
 * `updateField` (reference/main.js lignes 92-97). Réservé aux champs
 * "de contenu" du courrier (objet, lieu, expéditeur…), jamais aux champs
 * de suivi (voir `setSuiviField`). Une valeur vide supprime la clé plutôt
 * que d'y stocker une chaîne vide. */
export async function updateField(app: App, file: TFile, key: string, value: string): Promise<void> {
  await withSubmissionWrite(file, () => app.fileManager.processFrontMatter(file, (fm: CourrierFrontmatter) => {
    const text = value.trim();
    const previous = fm[key];
    if (text) fm[key] = text;
    else delete fm[key];
    if ((key === "destinataire" || (key === "a" && fm.modele === "note"))
      && (fm.dossier_a_envoyer || fm.dossier_editorial || "destinataire_nom" in fm)) {
      const firstLine = (address: string) => address.split(/\r?\n/u).map(line => line.trim()).find(Boolean);
      const name = firstLine(text);
      const oldName = typeof previous === "string" ? firstLine(previous) : Array.isArray(previous)
        ? firstLine(previous.filter(line => typeof line === "string").join("\n")) : undefined;
      if (!name) delete fm.destinataire_nom;
      else if (name !== oldName || !fm.destinataire_nom) fm.destinataire_nom = name;
      if (fm.modele === "note") {
        const alternate = key === "a" ? "destinataire" : "a";
        if (text) fm[alternate] = text;
        else delete fm[alternate];
      }
    }
    fm.updated = new Date().toISOString();
  }));
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?=\r?\n|$)/u;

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
  const match = content.match(FRONTMATTER);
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
  return extractRawBody(content).trim();
}


/** Corps intact, avec les retours et espaces qui suivent le délimiteur YAML. */
export function extractRawBody(content: string): string {
  return content.replace(FRONTMATTER, "");
}
