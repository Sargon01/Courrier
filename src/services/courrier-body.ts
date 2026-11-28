import type { App, TFile } from "obsidian";
import { withSubmissionWrite } from "../utils/frontmatter.js";

/** Insère une formule d'appel juste après le bloc frontmatter, au tout
 * début du corps — port fidèle du gestionnaire `appelSel` de l'original
 * (reference/main.js lignes 470-480 : `app.vault.process`, insertion après
 * le premier `---\n...\n---` trouvé, ou en tête de fichier si aucune
 * frontmatter). `vault.process` (API Vault publique) garantit une
 * lecture-modification-écriture atomique — pas de lecture séparée suivie
 * d'un `vault.modify` qui pourrait écraser une modification concurrente. */
export async function insertFormuleAppel(app: App, file: TFile, formule: string): Promise<void> {
  await withSubmissionWrite(file, () => app.vault.process(file, (data) => {
    // `\r?\n*` (pas `\n?`) après la clôture `---` : absorbe toutes les
    // lignes vides déjà présentes entre la frontmatter et le corps, pour
    // ne jamais produire de double ligne vide avec celle insérée ici.
    const match = /^---\r?\n[\s\S]*?\r?\n---\r?\n*/.exec(data);
    if (match) return data.replace(match[0], `${match[0].replace(/\n*$/, "\n")}${formule}\n\n`);
    return `${formule}\n\n${data}`;
  }));
}

/** Insère une formule de politesse en fin de corps — port fidèle du
 * gestionnaire `polSel` de l'original (reference/main.js lignes 482-491,
 * `vault.append`). */
export async function insertFormulePolitesse(app: App, file: TFile, formule: string): Promise<void> {
  await withSubmissionWrite(file, () => app.vault.append(file, `\n\n${formule}`));
}
