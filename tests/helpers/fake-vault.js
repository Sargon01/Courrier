const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../../.test-dist/${path}`, import.meta.url).href;

const { TFile, TFolder, stringifyYaml, parseYaml } = await import(
  isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js")
);
const { createFakeEventBus } = await import("./fake-event-bus.js");

/** Découpe un contenu de fichier en {fm, body, hadFrontmatter} — même
 * frontière que le regex utilisé par `extractFrontmatter`/`extractBody`
 * (src/utils/frontmatter.ts), mais qui préserve `body` OCTET PAR OCTET
 * (pas de `.trim()`) : c'est ce que `fileManager.processFrontMatter` fait
 * réellement dans Obsidian — il ne touche jamais au corps. */
function splitFrontmatter(content) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(content);
  if (!match) return { fm: {}, body: content, hadFrontmatter: false };
  let fm;
  try {
    fm = parseYaml(match[1]) || {};
  } catch {
    fm = {};
  }
  return { fm, body: match[2], hadFrontmatter: true };
}

/** Reproduit `app.fileManager.processFrontMatter` — RÉSERVÉ AUX TESTS.
 * Comportement répliqué de la vraie API Obsidian, vérifié par
 * tests/frontmatter.test.js :
 *   - le corps du fichier n'est jamais modifié, quel que soit ce que fait
 *     le callback sur la frontmatter (même les espaces/retours à la ligne
 *     du corps sont préservés à l'identique) ;
 *   - si le fichier n'a pas de bloc frontmatter, un bloc vide est créé (le
 *     callback reçoit `{}`) plutôt que de lever ;
 *   - un bloc frontmatter invalide retombe sur `{}` (mêmes garanties que
 *     extractFrontmatter) plutôt que de lever. */
async function processFrontMatter(file, callback) {
  const { fm, body } = splitFrontmatter(file.content ?? "");
  callback(fm);
  const yaml = stringifyYaml(fm);
  file.content = yaml ? `---\n${yaml}---\n${body}` : body;
}

/** Fabrique un fichier + une app minimale pour les tests de frontmatter
 * (Lot 2). `content` est le contenu initial complet du fichier (avec ou
 * sans bloc frontmatter). */
export function createFrontmatterFixture(path, content) {
  const file = new TFile(path, content);
  file.content = content;
  const app = {
    fileManager: { processFrontMatter },
    vault: {
      async read(f) {
        return f.content ?? "";
      },
    },
  };
  return { file, app };
}

/** Fabrique un coffre en mémoire (fichiers + dossiers + cache de
 * métadonnées) — RÉSERVÉ AUX TESTS, utilisé à partir du Lot 3 pour les
 * services qui parcourent des dossiers (`contacts`, `templates-folder`) au
 * lieu d'un seul fichier isolé (voir `createFrontmatterFixture`
 * ci-dessus, toujours utilisée telle quelle par les tests du Lot 2).
 *
 * Simplification assumée de test : le cache de métadonnées est
 * resynchronisé de façon synchrone à chaque `create`/`modify`/
 * `processFrontMatter`, alors que la vraie API Obsidian le met à jour de
 * façon asynchrone en arrière-plan — hors de portée de ces tests unitaires,
 * qui ne vérifient que la logique des services, pas le délai réel du
 * cache. */
export function createFakeVault(entries = []) {
  const files = new Map();
  const metadataFrontmatter = new Map();

  function parentPath(path) {
    const idx = path.lastIndexOf("/");
    return idx === -1 ? "" : path.slice(0, idx);
  }

  function registerInParent(entry) {
    const parent = files.get(parentPath(entry.path));
    if (parent && parent.children) {
      entry.parent = parent;
      parent.children.push(entry);
    }
  }

  function syncMetadata(file) {
    const { fm } = splitFrontmatter(file.content ?? "");
    if (Object.keys(fm).length > 0) metadataFrontmatter.set(file.path, fm);
    else metadataFrontmatter.delete(file.path);
  }

  for (const entry of entries) {
    files.set(entry.path, entry);
    if (entry instanceof TFile) syncMetadata(entry);
  }
  // Deuxième passe pour relier parent/enfant : l'ordre des `entries` n'est
  // pas garanti (un dossier peut être listé après ses propres fichiers).
  for (const entry of entries) registerInParent(entry);

  // Bus d'événements vault ("create"/"rename"/"delete") — RÉSERVÉ AUX
  // TESTS, ajouté au Lot 9 pour tester le rafraîchissement du registre.
  // `metadataCache.on("changed", ...)` reste géré séparément par chaque
  // harnais de test (convention déjà établie aux Lots 7-8) : seuls les
  // événements vraiment "vault" (fichier créé/déplacé/supprimé) sont
  // centralisés ici.
  const vaultBus = createFakeEventBus();

  function removeFromParent(entry) {
    if (entry.parent && entry.parent.children) {
      entry.parent.children = entry.parent.children.filter((c) => c !== entry);
    }
  }

  const vault = {
    getAbstractFileByPath(path) {
      return files.get(path) || null;
    },
    getMarkdownFiles() {
      return [...files.values()].filter((f) => f instanceof TFile && f.extension === "md");
    },
    on(event, callback) {
      return vaultBus.on(event, callback);
    },
    async read(file) {
      return file.content ?? "";
    },
    async create(path, content) {
      const file = new TFile(path, content);
      file.content = content;
      files.set(path, file);
      registerInParent(file);
      syncMetadata(file);
      await vaultBus.trigger("create", file);
      return file;
    },
    async createFolder(path) {
      const folder = new TFolder(path, []);
      files.set(path, folder);
      registerInParent(folder);
      return folder;
    },
    /** Reproduit `Vault.copy` — RÉSERVÉ AUX TESTS (Lot 14C). Copie le
     * contenu texte ou binaire selon ce que porte le fichier source ; ne
     * déclenche pas d'événement "create" (l'original non plus, `copy` a
     * son propre chemin dans l'API réelle, sans événement dédié simulé
     * ici — aucun appelant actuel n'en a besoin). */
    async copy(file, newPath) {
      const copied = new TFile(newPath, file.content ?? "");
      copied.content = file.content ?? "";
      if (file.binaryContent) copied.binaryContent = file.binaryContent;
      copied.extension = file.extension;
      copied.basename = newPath.split("/").pop().replace(/\.[^.]+$/, "");
      files.set(newPath, copied);
      registerInParent(copied);
      syncMetadata(copied);
      return copied;
    },
    async modify(file, content) {
      file.content = content;
      syncMetadata(file);
    },
    /** Reproduit `Vault.process` — RÉSERVÉ AUX TESTS (Lot 14). Lecture,
     * transformation, écriture, dans cet ordre, comme la vraie API
     * (garantie d'atomicité non reproduite ici — hors de portée d'un test
     * unitaire à un seul thread). */
    async process(file, fn) {
      const result = fn(file.content ?? "");
      file.content = result;
      syncMetadata(file);
      return result;
    },
    /** Reproduit `Vault.append` — RÉSERVÉ AUX TESTS (Lot 14). */
    async append(file, data) {
      file.content = (file.content ?? "") + data;
      syncMetadata(file);
    },
    async rename(entry, newPath) {
      if (files.has(newPath)) throw new Error(`Le chemin existe déjà : ${newPath}`);
      const oldPath = entry.path;
      const descendants = [...files.values()].filter(child => child === entry || child.path.startsWith(oldPath + "/"));
      removeFromParent(entry);
      for (const child of descendants) {
        files.delete(child.path);
        metadataFrontmatter.delete(child.path);
        child.path = newPath + child.path.slice(oldPath.length);
        child.name = child.path.split("/").pop();
        files.set(child.path, child);
        if (child instanceof TFile) {
          child.basename = child.name.replace(/\.[^.]+$/, "");
          child.extension = child.name.split(".").pop();
          syncMetadata(child);
        }
      }
      registerInParent(entry);
      await vaultBus.trigger("rename", entry, oldPath);
    },
    async delete(entry) {
      if (entry instanceof TFolder) for (const child of [...entry.children]) await vault.delete(child);
      files.delete(entry.path);
      removeFromParent(entry);
      metadataFrontmatter.delete(entry.path);
      await vaultBus.trigger("delete", entry);
    },
    /** Lit le contenu binaire d'un fichier fixture — les tests posent
     * `file.binaryContent` (un Uint8Array) à la création ; posent
     * `file.readBinaryShouldFail = true` pour simuler une image illisible
     * (Lot 5, tests/docx-export.test.js). */
    async readBinary(file) {
      if (file.readBinaryShouldFail) throw new Error(`Lecture binaire impossible : ${file.path}`);
      if (!file.binaryContent && file.extension === "md") return new TextEncoder().encode(file.content).buffer;
      if (!file.binaryContent) throw new Error(`Fichier binaire introuvable : ${file.path}`);
      return file.binaryContent;
    },
    async createBinary(path, data) {
      const file = new TFile(path, "");
      file.binaryContent = data instanceof Uint8Array ? data : new Uint8Array(data);
      files.set(path, file);
      registerInParent(file);
      return file;
    },
  };

  const metadataCache = {
    getFileCache(file) {
      const fm = metadataFrontmatter.get(file.path);
      return fm ? { frontmatter: fm } : null;
    },
  };

  const fileManager = {
    async processFrontMatter(file, callback) {
      const { fm, body } = splitFrontmatter(file.content ?? "");
      callback(fm);
      const yaml = stringifyYaml(fm);
      file.content = yaml ? `---\n${yaml}---\n${body}` : body;
      syncMetadata(file);
    },
    /** Reproduit `FileManager.trashFile` — RÉSERVÉ AUX TESTS (Lot 12).
     * Le vrai comportement (corbeille système ou `.trash` du coffre selon
     * les réglages de l'utilisatrice) n'a pas de sens en test : seule la
     * garantie observable importe ici — le fichier disparaît du coffre et
     * déclenche l'événement `delete`, exactement comme `vault.delete`. */
    async trashFile(entry) {
      await vault.delete(entry);
    },
  };

  const app = { vault, metadataCache, fileManager };
  /** Injecte une frontmatter directement dans le cache, en contournant le
   * parseur YAML simplifié du stub — utile pour les tests qui ont besoin
   * d'une valeur multi-lignes (ex. `destinataire` sur plusieurs lignes) que
   * `parseYaml` (tests/obsidian-runtime-stub.mjs, sous-ensemble volontaire
   * de YAML, voir son en-tête) ne sait pas reconstituer depuis du texte
   * brut. Ne touche jamais `file.content` : seul le cache est affecté. */
  function setFrontmatter(path, fm) {
    metadataFrontmatter.set(path, fm);
  }
  return { app, files, setFrontmatter };
}

export { splitFrontmatter, TFile, TFolder };
