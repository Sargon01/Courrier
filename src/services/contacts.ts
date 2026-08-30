import { Notice, TFile, TFolder, stringifyYaml, type App } from "obsidian";
import { DEFAULT_SETTINGS, type Contact, type CourrierSettings } from "../types.js";
import { normalizeSafeVaultPath } from "../utils/vault-path.js";

export function resolveContactsFolderPath(settings: CourrierSettings): string {
  const configured = typeof settings.contactsFolder === "string"
    ? settings.contactsFolder.trim()
    : "";
  const raw = configured || DEFAULT_SETTINGS.contactsFolder;
  return normalizeSafeVaultPath(raw);
}

async function ensureFolderPath(app: App, path: string): Promise<void> {
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFolder) return;
  if (existing) {
    throw new Error(`Impossible de créer le dossier Contacts : "${path}" existe déjà et n'est pas un dossier.`);
  }

  try {
    await app.vault.createFolder(path);
    const created = app.vault.getAbstractFileByPath(path);
    if (created instanceof TFolder) return;
    if (created) {
      throw new Error(`Impossible de créer le dossier Contacts : "${path}" existe déjà et n'est pas un dossier.`);
    }
  } catch (error: unknown) {
    const after = app.vault.getAbstractFileByPath(path);
    if (after instanceof TFolder) return;
    if (error instanceof Error && error.message.trim().startsWith("Folder already exists")) return;
    throw error;
  }
}

/** Crée le dossier des contacts s'il n'existe pas déjà — port fidèle de
 * `ensureContactsFolder` (reference/main.js lignes 1171-1176).
 *
 * Dans le bundle d'origine, cette fonction était définie mais **jamais
 * appelée** (code mort — voir INVENTORY.md §11/§12). Contrairement à
 * l'écart envisagé un temps (l'appeler au chargement du plugin), la
 * décision retenue au Lot 12 est plus stricte : elle n'est appelée que
 * lorsque la fonctionnalité Contacts est réellement utilisée (ouverture de
 * `CourrierContactsView` — voir `courrier-contacts-view.ts`), jamais dans
 * `main.ts.onload`. La fonction elle-même reste un port fidèle — sans
 * effet si le dossier existe déjà. */
export async function ensureContactsFolder(app: App, settings: CourrierSettings): Promise<void> {
  const path = resolveContactsFolderPath(settings);
  const segments = path.split("/").filter((segment) => segment.length > 0);
  let current = "";

  for (const segment of segments) {
    current = current ? `${current}/${segment}` : segment;
    await ensureFolderPath(app, current);
  }
}

/** Liste les contacts (fichiers `.md` du dossier configuré, non
 * récursif) — port fidèle de `getContactsFromFolder`
 * (reference/main.js lignes 1178-1192). Seuls les fichiers `.md` sont
 * retenus ; tout autre type de fichier dans le dossier est ignoré. Un
 * fichier `.md` sans frontmatter (cache sans `frontmatter`) est également
 * exclu du résultat, comme dans l'original. */
export function getContactsFromFolder(app: App, settings: CourrierSettings): Contact[] {
  let folderPath: string;
  try {
    folderPath = resolveContactsFolderPath(settings);
  } catch {
    return [];
  }
  const folder = app.vault.getAbstractFileByPath(folderPath);
  const contacts: Contact[] = [];
  if (folder instanceof TFolder) {
    for (const file of folder.children) {
      if (file instanceof TFile && file.extension === "md") {
        const cache = app.metadataCache.getFileCache(file);
        if (cache && cache.frontmatter) {
          contacts.push({ ...(cache.frontmatter as Record<string, unknown>), _filePath: file.path });
        }
      }
    }
  }
  return contacts;
}

/** Crée un nouveau fichier de contact — port fidèle de `saveContactToFile`
 * (reference/main.js lignes 1194-1209).
 *
 * Nom de fichier sécurisé : caractères interdits du système de fichiers
 * (`\ / : * ? " < > |`) remplacés par `-`, repli sur "Nouveau contact" si
 * `nom` est vide. Collision de nom gérée par suffixe numérique croissant
 * (`-1`, `-2`, …) jusqu'à trouver un chemin libre — même logique que
 * `createNewCourrier` (voir INVENTORY.md §10), pas encore portée à ce
 * lot. */
export async function saveContactToFile(app: App, settings: CourrierSettings, contact: Contact): Promise<TFile> {
  const pathFolder = resolveContactsFolderPath(settings);
  await ensureContactsFolder(app, settings);
  const nomValue = typeof contact.nom === "string" ? contact.nom : "";
  const safeName = (nomValue || "Nouveau contact").replace(/[\\/:*?"<>|]/g, "-").trim();
  let fileName = `${safeName}.md`;
  let path = normalizeSafeVaultPath(pathFolder ? `${pathFolder}/${fileName}` : fileName);
  let counter = 1;
  while (app.vault.getAbstractFileByPath(path)) {
    fileName = `${safeName}-${counter}.md`;
    path = normalizeSafeVaultPath(pathFolder ? `${pathFolder}/${fileName}` : fileName);
    counter++;
  }
  const yaml = stringifyYaml(contact);
  const file = await app.vault.create(path, `---\n${yaml}---\n\n`);
  new Notice(`Contact enregistré dans ${path}`);
  return file;
}

/** Modifie un contact existant **sans écraser son corps Markdown** —
 * corrige le bug de l'original (voir INVENTORY.md §12, décision
 * verrouillée #8). Dans le bundle d'origine, l'édition d'un contact
 * (bouton crayon de `CourrierContactsView`) appelait
 * `vault.modify(contactFile, "---\n"+yaml+"---\n\n")`, remplaçant
 * *l'intégralité* du contenu du fichier par la seule frontmatter — tout
 * texte que l'utilisatrice aurait ajouté sous la frontmatter (notes
 * libres, historique manuel…) était perdu.
 *
 * Cette version utilise `processFrontMatter`, qui ne touche jamais au
 * corps du fichier et ne supprime aucune propriété YAML absente de
 * `updated` : seules les clés effectivement présentes dans `updated` sont
 * écrites, toute autre propriété déjà présente dans le fichier (y compris
 * une propriété inconnue de ce plugin) reste intacte. `_filePath` — champ
 * synthétique ajouté à la lecture par `getContactsFromFolder`, jamais une
 * vraie propriété YAML — est explicitement exclu de l'écriture. */
export async function updateContactFile(app: App, file: TFile, updated: Contact): Promise<void> {
  await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(updated)) {
      if (key === "_filePath") continue;
      fm[key] = value;
    }
  });
  new Notice("Contact mis à jour.");
}

/** Supprime un fichier de contact — ajouté au Lot 12 (aucun équivalent
 * dans l'original : la suppression y passait par `vault.trash(file, true)`
 * directement dans `CourrierContactsView`, jamais extraite en fonction
 * réutilisable — voir INVENTORY.md §123). `fileManager.trashFile` (API
 * publique) plutôt que `vault.delete` : respecte la préférence de
 * suppression de l'utilisatrice (corbeille système ou `.trash` du coffre),
 * le même comportement que le `vault.trash(file, true)` de l'original.
 * Ne demande elle-même aucune confirmation — c'est la vue appelante qui
 * doit s'assurer du consentement explicite avant d'appeler cette
 * fonction. */
export async function deleteContactFile(app: App, file: TFile): Promise<void> {
  await app.fileManager.trashFile(file);
  new Notice("Contact supprimé.");
}
