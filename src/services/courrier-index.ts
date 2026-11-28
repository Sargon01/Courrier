import type { App, TFile } from "obsidian";
import { isKnownTemplateKey, TEMPLATES } from "../constants.js";
import { getSuiviField } from "../utils/frontmatter.js";
import { validateBeforeExport } from "./validation.js";
import type { CourrierSettings } from "../types.js";

/** Une ligne du registre — port fidèle de la forme construite par
 * `collectRows` (reference/main.js, `CourrierRegistreView`), enrichi d'un
 * indicateur `incomplete` (Lot 9, réutilise `validateBeforeExport` du
 * Lot 3 plutôt qu'une règle de validation dupliquée). */
export interface CourrierIndexRow {
  file: TFile;
  modele: string;
  modeleLabel: string;
  date: string;
  destinataire: string;
  objet: string;
  statut: string;
  ref: string;
  relance: string;
  /** `true` si le gabarit est reconnu et qu'il lui manque au moins un champ
   * requis (`validateBeforeExport`) — ou si le gabarit lui-même n'est pas
   * reconnu. N'empêche jamais l'affichage de la ligne, juste un indicateur
   * visuel côté vue (voir RECONSTRUCTION_PLAN.md, Lot 9 : "sans faire
   * planter la vue"). */
  incomplete: boolean;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Construit l'index des courriers du coffre — port fidèle de
 * `collectRows` (reference/main.js) pour les exclusions de dossier
 * (`modelesFolder`/`contactsFolder`), mais **plus strict qu'elle** pour la
 * reconnaissance : seuls les fichiers dont `modele` est l'une des 4 clés
 * connues (`isKnownTemplateKey`, constants.ts) sont retenus — écart
 * délibéré avec l'original, voir AUDIT-FIDELITE.md §5/§Corrections. Une
 * note ordinaire portant par coïncidence une propriété `modele` (ex. une
 * note Feuillets) n'est donc plus jamais confondue avec un courrier.
 *
 * Utilise exclusivement l'API publique (`vault.getMarkdownFiles`,
 * `metadataCache.getFileCache`) — aucune lecture de fichier, uniquement le
 * cache déjà maintenu par Obsidian. Pensée pour être appelée une fois par
 * rafraîchissement (création/modification/renommage/suppression), jamais à
 * chaque interaction de recherche/tri/filtre (voir `CourrierRegistreView`,
 * qui met le résultat en cache et ne rappelle cette fonction que sur ces
 * événements — voir RECONSTRUCTION_PLAN.md, Lot 9). */
export function buildCourrierIndex(app: App, settings: CourrierSettings): CourrierIndexRow[] {
  const files = app.vault.getMarkdownFiles();
  const rows: CourrierIndexRow[] = [];
  const modelesFolder = settings.modelesFolder;
  const contactsFolder = settings.contactsFolder;

  for (const file of files) {
    if (file.path.split("/").slice(0, -1).includes("Versions envoyées")) continue;
    if (modelesFolder && file.path.startsWith(modelesFolder)) continue;
    if (contactsFolder && file.path.startsWith(contactsFolder)) continue;

    const cache = app.metadataCache.getFileCache(file);
    const fm = cache?.frontmatter;
    if (!fm || !isKnownTemplateKey(fm.modele)) continue;

    const modeleLabel = TEMPLATES[fm.modele].label;

    const statutRaw = getSuiviField(fm, "statut");
    const relanceRaw = getSuiviField(fm, "date_relance");

    const incomplete = validateBeforeExport(fm, TEMPLATES[fm.modele]).length > 0;

    rows.push({
      file,
      modele: fm.modele,
      modeleLabel,
      date: asString(fm.date),
      destinataire: asString(fm.destinataire).split("\n")[0] || "",
      objet: asString(fm.objet),
      statut: (typeof statutRaw === "string" && statutRaw) || "Brouillon",
      ref: asString(fm.ref),
      relance: typeof relanceRaw === "string" ? relanceRaw : "",
      incomplete,
    });
  }

  return rows;
}

/** Statuts jamais considérés "en retard" même avec une relance dépassée.
 * Mise à jour au Lot 10 avec la nouvelle liste de statuts (voir
 * `STATUTS`, constants.ts) : "Répondu" et "Classé" sont les équivalents
 * "plus besoin de relance" de l'ancien `['Traité', 'Classé', 'Archivé']` —
 * un courrier répondu ou classé n'a plus de suite à donner. Décision prise
 * pour ce lot faute de correspondance biunivoque exacte avec l'ancienne
 * liste (à confirmer si une autre répartition est souhaitée). */
const TERMINAL_STATUTS = new Set(["Répondu", "Classé"]);

/** Une ligne est "en retard" si sa relance est passée et que son statut
 * n'est pas déjà un statut terminal — même règle que le bandeau d'alerte
 * du panneau d'origine, réutilisée ici pour la mise en évidence de ligne. */
export function isOverdue(row: CourrierIndexRow, today: string = new Date().toISOString().slice(0, 10)): boolean {
  return Boolean(row.relance) && row.relance <= today && !TERMINAL_STATUTS.has(row.statut);
}
