/** Élément DOM minimal, RÉSERVÉ AUX TESTS — reproduit juste assez des
 * extensions `createEl`/`createDiv`/`createSpan`/`empty`/`addClass` que la
 * vraie API Obsidian ajoute au prototype `HTMLElement` au démarrage de
 * l'application (jamais fournies par le paquet npm "obsidian", qui n'a
 * pas d'implémentation runtime — voir tests/obsidian-runtime-stub.mjs).
 * Suffisant pour tester `CourrierPanelView` (Lot 7) sans navigateur ni
 * vrai DOM. */
export class FakeElement {
  constructor(tag = "div", options = {}) {
    this.tag = tag;
    this.children = [];
    this.classes = new Set();
    this.events = new Map();
    this.text = options.text ?? "";
    this.attributes = options.attr ?? {};
    if (options.value !== undefined) this.value = options.value;
    if (options.cls) this.addClass(options.cls);
  }

  createEl(tag, options = {}) {
    const child = new FakeElement(tag, options);
    this.children.push(child);
    return child;
  }

  createDiv(options = {}) {
    return this.createEl("div", options);
  }

  createSpan(options = {}) {
    return this.createEl("span", options);
  }

  addClass(names) {
    for (const name of String(names).split(" ")) {
      if (name) this.classes.add(name);
    }
  }

  removeClass(names) {
    for (const name of String(names).split(" ")) this.classes.delete(name);
  }

  setText(text) {
    this.text = String(text);
    return this;
  }

  setAttr(name, value) {
    this.attributes[name] = value;
  }

  addEventListener(name, callback) {
    this.events.set(name, callback);
  }

  empty() {
    this.children = [];
  }
}

export function allElements(element) {
  return [element, ...element.children.flatMap(allElements)];
}

export function textsOf(container) {
  return allElements(container).map((el) => el.text).filter(Boolean);
}

export function buttonsOf(container) {
  return allElements(container).filter((el) => el.tag === "button");
}

export function buttonWithText(container, text) {
  return buttonsOf(container).find((b) => b.text === text);
}
