import type { CourrierSettings } from "../types.js";

/** Construit le bloc expéditeur multi-lignes à partir de l'identité par
 * défaut des réglages (Lot 13, voir AUDIT-FIDELITE.md) — même forme que le
 * bloc destinataire construit à partir d'un contact
 * (`buildDestinataireFromContact`, `new-courrier-modal.ts`, Lot 12), pour
 * rester cohérent visuellement dans le DOCX/l'impression. Lignes vides
 * filtrées, jamais de valeur "undefined" affichée. */
export function buildExpediteurBlock(settings: CourrierSettings): string {
  const lines = [
    settings.expediteurNom,
    settings.expediteurOrganisation,
    settings.expediteurAdresse,
    settings.expediteurComplement,
    [settings.expediteurCodePostal, settings.expediteurVille].filter(Boolean).join(" "),
    settings.expediteurPays,
  ];
  return lines.filter((line) => line && line.trim() !== "").join("\n");
}
