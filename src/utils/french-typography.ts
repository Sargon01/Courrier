/** Nettoyage typographique français (apostrophes, espaces insécables,
 * guillemets) — port fidèle de `cleanFrenchTypography`
 * (reference/main.js lignes 1240-1246, méthode de `CourrierPlugin`,
 * portée ici en fonction pure car elle ne référence jamais `this`).
 *
 * Rappel de comportement (voir INVENTORY.md §10) : appliquée uniquement
 * dans les chemins d'export (DOCX, impression) — jamais en direct dans le
 * panneau d'édition. Le texte affiché à l'écran pendant la rédaction reste
 * brut ; seul le texte exporté est typographié.
 *
 * Signature `string | null | undefined` plutôt que `unknown` (comme
 * l'original JavaScript non typé le permettait) : tous les appelants réels
 * de ce plugin passent des chaînes ou des valeurs absentes — jamais des
 * objets — donc cette contrainte ne change aucun comportement observable
 * tout en évitant `String()` sur une valeur potentiellement non stringifiable. */
export function cleanFrenchTypography(text: string | null | undefined): string {
  if (!text) return "";
  const nbsp = " ";
  const nbThinSp = " ";
  return String(text)
    .replace(/'/g, "’")
    .replace(/\b--\b/g, "–")
    .replace(/\b---\b/g, "—")
    .replace(/\b\.\.\.\b/g, "…")
    .replace(/([\wÀ-ÿ…!?.])([;:!?])/g, (_m: string, p1: string, p2: string) =>
      p2 === ";" || p2 === "!" || p2 === "?" ? `${p1}${nbThinSp}${p2}` : `${p1}${nbsp}${p2}`
    )
    .replace(/(^|[\s(«])"([^"]+)"/g, `$1«${nbsp}$2${nbsp}»`)
    .replace(/«[ \t]+/g, `«${nbsp}`)
    .replace(/[ \t]+»/g, `${nbsp}»`);
}
