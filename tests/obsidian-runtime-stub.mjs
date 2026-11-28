/* Stub minimal du paquet "obsidian" pour les tests (node --test), qui
 * s'exécutent hors d'un vrai environnement Obsidian. Le paquet npm
 * "obsidian" ne fournit que des déclarations de types, aucune implémentation
 * runtime — ce stub la remplace pour les besoins des tests uniquement.
 * En production, esbuild.config.mjs marque "obsidian" comme externe : c'est
 * la vraie implémentation d'Obsidian qui est utilisée, jamais ce stub.
 * Pattern repris du dépôt sœur Feuillets (test/obsidian-runtime-stub.mjs). */

export function setIcon(element, icon) {
  if (element && typeof element === "object") element.icon = icon;
}

export function setTooltip() {}

export const Platform = {
  isMobile: false,
  isDesktop: true,
};

/** `registerEvent`/`unload` centralisés ici (au lieu d'être dupliqués dans
 * `Plugin` et `ItemView` séparément) : `unload()` désabonne réellement
 * chaque référence via `ref.unsubscribe()` — reproduit la vraie garantie
 * d'Obsidian ("registerEvent nettoie automatiquement à la fermeture"),
 * testable via `tests/courrier-panel-view.test.js` ("absence de fuite
 * d'événements") plutôt que simplement supposée. `ref` est ce que
 * renvoie `Events.on()` du faux bus d'événements (voir
 * tests/helpers/fake-event-bus.js) — n'importe quel objet avec une
 * méthode `unsubscribe()` optionnelle convient aussi. */
export class Component {
  constructor() {
    this._registeredEvents = [];
    this._registeredCleanup = [];
  }
  load() {}
  unload() {
    for (const ref of this._registeredEvents) ref?.unsubscribe?.();
    this._registeredEvents = [];
    for (const callback of this._registeredCleanup.splice(0)) callback();
  }
  register(callback) { this._registeredCleanup.push(callback); }
  registerEvent(eventRef) {
    this._registeredEvents.push(eventRef);
    return eventRef;
  }
}

export class Plugin extends Component {
  constructor(app, manifest) {
    super();
    this.app = app;
    this.manifest = manifest;
    this._data = undefined;
  }
  async loadData() {
    return this._data;
  }
  async saveData(data) {
    this._data = data;
  }
  addCommand(command) {
    this._commands ||= [];
    this._commands.push(command);
    return command;
  }
  addRibbonIcon(icon, title, callback) {
    this._ribbonIcons ||= [];
    const el = { icon, title, callback };
    this._ribbonIcons.push(el);
    return el;
  }
  addSettingTab(tab) {
    this._settingTab = tab;
  }
  registerView(type, factory) {
    this._views ||= {};
    this._views[type] = factory;
  }
}

export class ItemView extends Component {
  constructor(leaf) {
    super();
    this.leaf = leaf;
    this.app = leaf.app;
    this.contentEl = leaf.contentEl;
  }
  registerDomEvent(el, type, handler) {
    this._domEvents ||= [];
    this._domEvents.push({ el, type, handler });
    if (el && typeof el.addEventListener === "function") el.addEventListener(type, handler);
  }
}

export class TFile {
  constructor(path, content = "") {
    this.path = path;
    this.name = path.split("/").pop();
    this.basename = this.name.replace(/\.[^.]+$/, "");
    this.extension = this.name.split(".").pop();
    this.content = content;
    this.parent = null;
  }
}

export class TFolder {
  constructor(path, children = []) {
    this.path = path;
    this.name = path.split("/").pop();
    this.children = children;
    this.parent = null;
  }
}

export class Notice {
  static onCreate = null;
  constructor(message) {
    this.message = message;
    Notice.onCreate?.(message);
  }
}

export class Modal {
  constructor(app) {
    this.app = app;
    this.contentEl = { empty() {}, createEl() { return { createEl() { return {}; }, addEventListener() {} }; } };
  }
  close() {}
  open() {}
}

export class PluginSettingTab {
  constructor(app, plugin) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = { empty() {}, createEl() { return {}; } };
  }
  display() {}
  hide() {}
}

/** API fluide minimale — suffisante pour vérifier qu'un panneau déclare
 * les bons contrôles et pour déclencher leurs onChange en test. */
export class Setting {
  constructor(container) {
    this.container = container;
    this.name = "";
    this.desc = "";
    this.controls = [];
    if (container && Array.isArray(container._settings)) container._settings.push(this);
    else if (container) container._settings = [this];
  }
  setName(name) { this.name = name; return this; }
  setDesc(desc) { this.desc = desc; return this; }
  setHeading() { this.heading = true; return this; }
  addText(cb) {
    const control = {
      type: "text",
      value: "",
      inputEl: { value: "" },
      setValue(v) { this.value = v; this.inputEl.value = v; return this; },
      setPlaceholder(p) { this.placeholder = p; return this; },
      onChange(fn) { this.changeHandler = fn; return this; },
      change(v) { this.value = v; return this.changeHandler ? this.changeHandler(v) : undefined; },
    };
    cb(control);
    this.controls.push(control);
    return this;
  }
  addTextArea(cb) {
    const control = {
      type: "textarea",
      value: "",
      inputEl: { value: "" },
      setValue(v) { this.value = v; this.inputEl.value = v; return this; },
      setPlaceholder(p) { this.placeholder = p; return this; },
      onChange(fn) { this.changeHandler = fn; return this; },
      change(v) { this.value = v; return this.changeHandler ? this.changeHandler(v) : undefined; },
    };
    cb(control);
    this.controls.push(control);
    return this;
  }
  addDropdown(cb) {
    const control = {
      type: "dropdown",
      options: [],
      value: "",
      addOption(v, label) { this.options.push({ value: v, label }); return this; },
      setValue(v) { this.value = v; return this; },
      onChange(fn) { this.changeHandler = fn; return this; },
      select(v) { this.value = v; return this.changeHandler ? this.changeHandler(v) : undefined; },
    };
    cb(control);
    this.controls.push(control);
    return this;
  }
  addButton(cb) {
    const control = {
      type: "button",
      text: "",
      setButtonText(text) { this.text = text; return this; },
      setCta() { return this; },
      setWarning() { this.warning = true; return this; },
      setDestructive() { this.destructive = true; return this; },
      onClick(fn) { this.clickHandler = fn; return this; },
      click() { return this.clickHandler ? this.clickHandler() : undefined; },
    };
    cb(control);
    this.controls.push(control);
    return this;
  }
}

/** `stringifyYaml`/`parseYaml`, TESTS UNIQUEMENT (voir en-tête de fichier).
 * Sous-ensemble de YAML suffisant pour ce que Courrier produit réellement :
 * paires clé/valeur plates, un niveau d'imbrication (le sous-objet
 * `suivi`), et des listes à plat (`suivi.historique`). Round-trip vérifié
 * pour ces trois formes — pas un parseur YAML général, la vraie API
 * Obsidian en fournit un en runtime. */
export function stringifyYaml(value, indent = 0) {
  const pad = "  ".repeat(indent);
  const lines = [];
  for (const [key, item] of Object.entries(value)) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      lines.push(`${pad}${key}:`);
      lines.push(stringifyYaml(item, indent + 1));
    } else if (Array.isArray(item)) {
      if (item.length === 0) {
        lines.push(`${pad}${key}: []`);
      } else {
        lines.push(`${pad}${key}:`);
        for (const el of item) lines.push(`${pad}  - ${el}`);
      }
    } else {
      lines.push(`${pad}${key}: ${item === undefined || item === null ? "" : String(item)}`);
    }
  }
  const rendered = lines.filter((l) => l !== "").join("\n");
  // Newline finale : nécessaire pour composer "---\n" + stringifyYaml(fm) +
  // "---\n" sans coller le dernier champ à la marque de fermeture (voir
  // tests/helpers/fake-vault.js, processFrontMatter).
  return indent === 0 && rendered ? `${rendered}\n` : rendered;
}

function indentOf(line) {
  const m = /^( *)/.exec(line);
  return m[1].length;
}

export function parseYaml(text) {
  const lines = text.split("\n").filter((l) => l.trim() !== "");

  function parseBlock(startIndex, baseIndent) {
    const result = {};
    let i = startIndex;
    while (i < lines.length) {
      const line = lines[i];
      const ind = indentOf(line);
      if (ind < baseIndent) break;
      const match = /^ *([^:]+):\s?(.*)$/.exec(line);
      if (!match) { i++; continue; }
      const key = match[1].trim();
      const rest = match[2];
      if (rest === "") {
        const next = i + 1;
        if (next < lines.length && indentOf(lines[next]) > baseIndent && /^ *- /.exec(lines[next])) {
          const arr = [];
          let j = next;
          const listIndent = indentOf(lines[j]);
          while (j < lines.length && indentOf(lines[j]) === listIndent && /^ *- /.exec(lines[j])) {
            arr.push(lines[j].trim().slice(2).trim());
            j++;
          }
          result[key] = arr;
          i = j;
        } else if (next < lines.length && indentOf(lines[next]) > baseIndent) {
          const nestedIndent = indentOf(lines[next]);
          const [nested, endIndex] = parseBlock(next, nestedIndent);
          result[key] = nested;
          i = endIndex;
        } else {
          result[key] = "";
          i++;
        }
      } else if (rest === "[]") {
        result[key] = [];
        i++;
      } else if (rest === "true" || rest === "false") {
        result[key] = rest === "true";
        i++;
      } else {
        result[key] = rest.trim();
        i++;
      }
    }
    return [result, i];
  }

  const [result] = parseBlock(0, 0);
  return result;
}

export function normalizePath(path) {
  return path.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\//, "");
}
