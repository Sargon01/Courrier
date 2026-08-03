import { FIELD_META } from "../constants.js";
import type { CourrierFrontmatter, LetterTemplate } from "../types.js";

/** Vérifie les champs requis d'un gabarit avant export et renvoie la liste
 * des libellés manquants — port fidèle de `validateBeforeExport`
 * (reference/main.js lignes 1233-1239).
 *
 * Écart assumé avec l'original (voir INVENTORY.md §12, décision
 * verrouillée #2) : cette fonction existait déjà dans le bundle d'origine,
 * intacte, mais son résultat n'était **jamais consulté** par aucun
 * appelant — l'export DOCX/PDF continuait silencieusement même avec
 * `objet` (ou `a` pour le gabarit note) manquant. Cette réécriture
 * connecte réellement le résultat aux exports (Lot 5, DOCX orchestré) :
 * un export avec un champ requis manquant sera désormais bloqué avec un
 * message clair. La fonction de validation elle-même reste un port fidèle,
 * aucune règle de validation n'est ajoutée ou retirée. */
export function validateBeforeExport(fm: CourrierFrontmatter, template: LetterTemplate): string[] {
  const missing: string[] = [];
  for (const key of template.fields) {
    // `FIELD_META[key]` est garanti défini par le typage (`FieldKey` dérive
    // des clés de FIELD_META) ; le `?.` reste une garde défensive fidèle au
    // `if (meta && ...)` de l'original, qui tolérait un JS non typé où ce
    // n'était pas garanti à la compilation.
    const meta = FIELD_META[key];
    if (meta?.required && !fm[key]) missing.push(meta.label);
  }
  return missing;
}
