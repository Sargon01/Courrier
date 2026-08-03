import type { CourrierSettings } from "../types.js";

/** Hôte minimal nécessaire à `nextChronoRef` — un sous-ensemble du plugin
 * (settings + persistance), pas la classe `Plugin` complète, pour rester
 * testable en isolation sans dépendre de `main.ts` (voir
 * RECONSTRUCTION_PLAN.md, Lot 3). */
export interface ChronoHost {
  settings: CourrierSettings;
  saveSettings(): Promise<void>;
}

/** Génère la prochaine référence chrono de l'année courante et persiste le
 * compteur — port fidèle de `nextChronoRef` (reference/main.js lignes
 * 1125-1134).
 *
 * Format inchangé : `"${année}-${compteur sur 3 chiffres}"`, ex.
 * "2026-001". Compteur global au coffre par année civile — non modifié
 * dans ce lot (voir INVENTORY.md §10/§12 : aucune décision de scoping par
 * dossier/service n'a été prise, fidélité conservée par défaut). */
export async function nextChronoRef(host: ChronoHost): Promise<string> {
  const year = new Date().getFullYear();
  host.settings.chrono = host.settings.chrono || {};
  const current = host.settings.chrono[year] || 0;
  const next = current + 1;
  host.settings.chrono[year] = next;
  await host.saveSettings();
  return `${year}-${String(next).padStart(3, "0")}`;
}
