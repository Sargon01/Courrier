import { isKnownTemplateKey, TEMPLATES } from "../constants.js";
import { getSuiviField } from "../utils/frontmatter.js";
import { validateBeforeExport } from "../services/validation.js";
import type { CourrierFrontmatter } from "../types.js";

/** Résumé lisible d'un courrier pour l'affichage dans le panneau latéral
 * (Lot 7) — jamais utilisé pour l'export (voir `prepareExportData`, Lot 5,
 * qui applique en plus la typographie française et la résolution des
 * variables dynamiques, inutiles pour un simple résumé). */
export interface CourrierSummary {
  templateLabel: string;
  destinataire: string;
  objet: string;
  ref: string;
  date: string;
  statut: string;
  relance: string;
  dateEnvoi: string;
  modelOrigin: string;
  /** Libellés des champs requis manquants — vide si le courrier est
   * exportable tel quel. Calculé via `validateBeforeExport` (Lot 3), la
   * même fonction qui bloque réellement les exports : le panneau affiche
   * exactement ce qui empêcherait un export, jamais une règle parallèle. */
  missingFields: string[];
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Construit le résumé affiché dans le panneau à partir de la frontmatter
 * — fonction pure, testable sans Obsidian. N'écrit jamais rien : lecture
 * seule, cohérent avec la contrainte du Lot 7 ("ne pas écrire dans le
 * courrier depuis cette vue"). */
export function buildCourrierSummary(fm: CourrierFrontmatter): CourrierSummary {
  const template = TEMPLATES[isKnownTemplateKey(fm.modele) ? fm.modele : "administratif"];

  // Même règle que le registre de l'original (reference/main.js,
  // collectRows) : seule la première ligne du destinataire multi-lignes
  // est affichée dans un résumé compact.
  const destinataire = asString(fm.destinataire).split("\n")[0] || "";

  const statutRaw = getSuiviField(fm, "statut");
  const statut = typeof statutRaw === "string" && statutRaw ? statutRaw : "Brouillon";

  const relanceRaw = getSuiviField(fm, "date_relance");
  const relance = typeof relanceRaw === "string" ? relanceRaw : "";
  const dateEnvoiRaw = getSuiviField(fm, "date_envoi");

  return {
    templateLabel: template.label,
    destinataire,
    objet: asString(fm.objet),
    ref: asString(fm.ref),
    date: asString(fm.date),
    statut,
    relance,
    dateEnvoi: typeof dateEnvoiRaw === "string" ? dateEnvoiRaw : "",
    modelOrigin: asString(fm.modele_origine) || "Origine du modèle non renseignée",
    missingFields: validateBeforeExport(fm, template),
  };
}
