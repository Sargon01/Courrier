/** Contexte de résolution pour `replaceDynamicVars` — objet arbitrairement
 * imbriqué (voir INVENTORY.md §9 : `prepareExportData` y place par exemple
 * `destinataire: { nom, adresse }`). */
export type DynamicVarsContext = Record<string, unknown>;

/** Résolution de jetons `{{a.b.c}}` dans un texte à partir d'un contexte
 * imbriqué — port fidèle de `replaceDynamicVars`
 * (reference/main.js lignes 101-111).
 *
 * Un chemin qui ne résout pas entièrement (segment manquant à un niveau
 * quelconque) laisse le jeton `{{...}}` inchangé dans le texte, plutôt que
 * de le remplacer par une chaîne vide — ce qui permet de repérer les
 * variables non résolues dans le résultat final. Une valeur résolue mais
 * falsy (0, "", null) donne une chaîne vide, comme dans l'original. */
export function replaceDynamicVars(text: string, dataContext: DynamicVarsContext): string {
  if (!text) return "";
  return text.replace(/\{\{([\w.]+)\}\}/g, (match: string, path: string) => {
    const parts = path.split(".");
    let val: unknown = dataContext;
    for (const p of parts) {
      const next = val && typeof val === "object" ? (val as Record<string, unknown>)[p] : undefined;
      if (next === undefined) return match;
      val = next;
    }
    if (!val) return "";
    // Les feuilles du contexte sont toujours des primitives en pratique
    // (chaînes ou nombres — voir prepareExportData, pas encore portée à ce
    // lot). Narrowing réel (pas une assertion) pour rester conforme à
    // `no-base-to-string` sans désactiver la règle.
    if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") return String(val);
    // Chemin jamais emprunté par les appelants réels de ce plugin — repli
    // fidèle au comportement JavaScript non typé de l'original, qui
    // stringifiait n'importe quelle valeur sans distinction de type.
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- repli documenté ci-dessus, jamais atteint en pratique
    return String(val);
  });
}
