/** Élément DOM minimal, RÉSERVÉ AUX TESTS — reproduit juste assez des
 * extensions `createEl`/`createDiv`/`createSpan`/`empty`/`addClass` que la
 * vraie API Obsidian ajoute au prototype `HTMLElement` au démarrage de
 * l'application (jamais fournies par le paquet npm "obsidian", qui n'a
 * pas d'implémentation runtime — voir tests/obsidian-runtime-stub.mjs).
 * Suffisant pour tester `CourrierPanelView` (Lot 7) sans navigateur ni
 * vrai DOM. */
export class FakeElement {
  constructor(tag = "div", options = {}, ownerDocument) {
    this.tag = tag;
    this.tagName = tag.toUpperCase();
    this.ownerDocument = ownerDocument ?? {
      activeElement: null,
    };
    this.parentElement = null;
    this.scrollTop = 0;
    this.children = [];
    this.classes = new Set();
    this.events = new Map();
    this.text = options.text ?? "";
    this.attributes = options.attr ?? {};
    if (tag === "input" || tag === "textarea" || options.value !== undefined) this.value = options.value ?? "";
    if (options.cls) this.addClass(options.cls);
  }

  createEl(tag, options = {}) {
    const child = new FakeElement(tag, options, this.ownerDocument);
    child.parentElement = this;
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

  getAttribute(name) { return this.attributes[name] ?? null; }
  hasClass(name) { return this.classes.has(name); }
  get win() { return { createDiv: () => new FakeElement("div", {}, this.ownerDocument) }; }
  get className() { return [...this.classes].join(" "); }
  get textContent() { return this.text; }
  get firstElementChild() { return this.children[0] ?? null; }
  get childNodes() { return this.children; }

  closest(selector) {
    if (selector.startsWith(".") && this.classes.has(selector.slice(1))) return this;
    return this.parentElement?.closest(selector) ?? null;
  }

  querySelectorAll(selector) {
    const names = selector.split(", ");
    return this.children.flatMap(child => [
      ...(names.includes(child.tag) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }

  replaceChildren(...children) {
    const focused = this.ownerDocument.activeElement;
    for (let parent = focused?.parentElement; parent; parent = parent.parentElement) {
      if (parent === this) {
        focused.blur();
        break;
      }
    }
    for (const child of this.children) child.parentElement = null;
    this.children = children;
    for (const child of children) child.parentElement = this;
  }

  focus() { this.ownerDocument.activeElement = this; }
  blur() {
    this.ownerDocument.activeElement = null;
    this.events.get("blur")?.();
  }
  setSelectionRange(start, end, direction) {
    this.selectionStart = start;
    this.selectionEnd = end;
    this.selectionDirection = direction;
  }
  dispatchEvent(event) { return this.events.get(event.type)?.(event); }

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
