import { TFile, TFolder, type App } from "obsidian";
import type { CourrierSettings, TextTemplateEntry } from "../types.js";
import { tryNormalizeSafeVaultPath } from "../utils/vault-path.js";

/** Liste récursive des modèles de texte (`.md`) sous le dossier configuré
 * — port fidèle de `getTextTemplates` (reference/main.js lignes
 * 1211-1231).
 *
 * `displayName` concatène le chemin des sous-dossiers traversés avec
 * `" / "` ; `name` reste le simple nom de fichier (basename). Aucune
 * protection contre les collisions de `displayName` entre sous-dossiers
 * homonymes, ni de tri — fidèle à l'original (voir INVENTORY.md §10) :
 * l'ordre est celui de `folder.children`, tel que rendu par Obsidian. */
export function getTextTemplates(app: App, settings: CourrierSettings): TextTemplateEntry[] {
  const folderPath = typeof settings.modelesFolder === "string"
    ? tryNormalizeSafeVaultPath(settings.modelesFolder)
    : null;
  if (folderPath === null) return [];
  const rootFolder = app.vault.getAbstractFileByPath(folderPath);
  const templates: TextTemplateEntry[] = [];

  if (!(rootFolder instanceof TFolder)) return templates;

  const scanFolder = (folder: TFolder, prefix = ""): void => {
    for (const child of folder.children) {
      if (child instanceof TFolder) {
        scanFolder(child, prefix ? `${prefix} / ${child.name}` : child.name);
      } else if (child instanceof TFile && child.extension === "md") {
        const displayName = prefix ? `${prefix} / ${child.basename}` : child.basename;
        templates.push({ name: child.basename, displayName, path: child.path });
      }
    }
  };

  scanFolder(rootFolder);
  return templates;
}
