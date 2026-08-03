import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice, Platform } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { checkPrintAvailability, preparePrintView, printCourrier } = await import(modulePath("src/export/print-view.js"));
const { exportCourrierDocx } = await import(modulePath("src/export/docx-export.js"));
const { DEFAULT_SETTINGS } = await import(modulePath("src/types.js"));
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");

function settings(overrides = {}) {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

function letterFile(path, frontmatterYaml, body) {
  return new TFile(path, `---\n${frontmatterYaml}---\n\n${body}`);
}

function withNotices(fn) {
  const notices = [];
  const previous = Notice.onCreate;
  Notice.onCreate = (m) => notices.push(m);
  return Promise.resolve(fn(notices)).finally(() => {
    Notice.onCreate = previous;
  });
}

/** Faux document — juste assez de surface pour print-view.ts : création
 * d'éléments, attachement/retrait du body, un querySelector minimal. Pas
 * de DOMParser dans les tests : `insertHtml` est injecté et fait juste
 * "container.dataset.html = html" pour observer ce qui a été transmis,
 * sans dépendre d'un vrai moteur HTML (absent de Node). */
function createFakeDoc() {
  const body = {
    children: [],
    classNames: new Set(),
    classList: {
      add(name) { body.classNames.add(name); },
      remove(name) { body.classNames.delete(name); },
      contains(name) { return body.classNames.has(name); },
    },
    appendChild(el) {
      this.children.push(el);
    },
    querySelector(selector) {
      const cls = selector.replace(/^\./, "");
      return this.children.find((c) => c.className === cls) || null;
    },
  };
  const doc = {
    body,
    head: {
      children: [],
      appendChild(el) { this.children.push(el); },
    },
    querySelector() { return null; },
    createElement(tag) {
      const el = {
        tag,
        className: "",
        textContent: "",
        style: { cssText: "" },
        dataset: {},
        children: [],
        appendChild(child) {
          this.children.push(child);
        },
        remove() {
          const idx = body.children.indexOf(el);
          if (idx !== -1) body.children.splice(idx, 1);
          const headIdx = doc.head.children.indexOf(el);
          if (headIdx !== -1) doc.head.children.splice(headIdx, 1);
        },
      };
      return el;
    },
    importNode(node) {
      return node;
    },
  };
  return { doc, body };
}

function fakeInsertHtml(container, html) {
  container.dataset.html = html;
}

function createFakeWin({ hasPrint = true, withRaf = false, onPrint } = {}) {
  const listeners = {};
  let printCalls = 0;
  const rafCalls = [];
  const win = {
    addEventListener(type, listener) {
      (listeners[type] ||= []).push(listener);
    },
  };
  if (hasPrint) {
    win.print = () => {
      printCalls += 1;
      onPrint?.();
    };
  }
  if (withRaf) {
    // Asynchrone (microtask) plutôt que synchrone — comme le vrai
    // `requestAnimationFrame`, jamais résolu dans le même tick que
    // l'appel : un `waitForNextPaint` qui appellerait `print()` de façon
    // synchrone malgré la présence de `requestAnimationFrame` passerait ce
    // test à tort.
    win.requestAnimationFrame = (callback) => {
      rafCalls.push(callback);
      Promise.resolve().then(callback);
      return rafCalls.length;
    };
  }
  return {
    win,
    getPrintCalls: () => printCalls,
    getRafCallCount: () => rafCalls.length,
    fireAfterPrint: () => (listeners.afterprint || []).forEach((l) => l()),
  };
}

// --- checkPrintAvailability ---

test("checkPrintAvailability : disponible sur bureau avec window.print présent", () => {
  const previous = Platform.isMobile;
  Platform.isMobile = false;
  try {
    const { win } = createFakeWin({ hasPrint: true });
    assert.deepEqual(checkPrintAvailability(win), { available: true });
  } finally {
    Platform.isMobile = previous;
  }
});

test("checkPrintAvailability : indisponible sur mobile, message explicite", () => {
  const previous = Platform.isMobile;
  Platform.isMobile = true;
  try {
    const { win } = createFakeWin({ hasPrint: true });
    const result = checkPrintAvailability(win);
    assert.equal(result.available, false);
    assert.match(result.reason, /mobile/i);
  } finally {
    Platform.isMobile = previous;
  }
});

test("checkPrintAvailability : indisponible si window.print n'existe pas, même sur bureau", () => {
  const previous = Platform.isMobile;
  Platform.isMobile = false;
  try {
    const { win } = createFakeWin({ hasPrint: false });
    const result = checkPrintAvailability(win);
    assert.equal(result.available, false);
    assert.match(result.reason, /disponible/i);
  } finally {
    Platform.isMobile = previous;
  }
});

// --- preparePrintView : validation avant tout rendu ---

test("preparePrintView : courrier valide produit un HTML avec les zones attendues", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Demande de subvention\ndestinataire: Monsieur le Maire\n", "Corps du courrier.");
  const { app } = createFakeVault([file]);

  const result = await preparePrintView(app, settings(), file);

  assert.equal(result.success, true);
  assert.ok(result.html.includes("Demande de subvention"));
  assert.ok(result.html.includes("Monsieur le Maire"));
  assert.ok(result.html.includes("Corps du courrier"));
});

test("preparePrintView : champ requis manquant bloque la préparation, aucun HTML produit", async () => {
  const file = letterFile("Demande.md", "modele: administratif\n", "Corps.");
  const { app } = createFakeVault([file]);

  const result = await preparePrintView(app, settings(), file);

  assert.equal(result.success, false);
  assert.match(result.message, /Objet/);
  assert.equal(result.html, undefined);
});

// --- printCourrier : orchestration complète ---

test("printCourrier : indisponible sur mobile — aucune préparation, DOM jamais touché, print jamais appelé", async () => {
  const previous = Platform.isMobile;
  Platform.isMobile = true;
  try {
    const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
    const { app } = createFakeVault([file]);
    const { doc, body } = createFakeDoc();
    const { win, getPrintCalls } = createFakeWin();

    await withNotices(async (notices) => {
      const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });
      assert.equal(result.success, false);
      assert.equal(getPrintCalls(), 0);
      assert.equal(body.children.length, 0, "aucun conteneur d'impression créé");
      assert.ok(notices.some((m) => /mobile/i.test(m)));
    });
  } finally {
    Platform.isMobile = previous;
  }
});

test("printCourrier : validation appelée avant impression — champ manquant bloque, aucune impression", async () => {
  const file = letterFile("Demande.md", "modele: administratif\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  const { win, getPrintCalls } = createFakeWin();

  await withNotices(async (notices) => {
    const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

    assert.equal(result.success, false);
    assert.match(result.message, /manquant/);
    assert.equal(getPrintCalls(), 0, "aucune impression lorsque la validation échoue");
    assert.equal(body.children.length, 0, "aucun conteneur d'impression créé");
    assert.ok(notices.some((m) => /manquant/.test(m)));
  });
});

test("printCourrier : courrier valide — un conteneur créé, contenu inséré, impression appelée une seule fois", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps identifiable.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  const { win, getPrintCalls } = createFakeWin();

  const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(result.success, true);
  assert.equal(getPrintCalls(), 1, "window.print() appelé exactement une fois");
  assert.equal(body.children.length, 1, "un seul conteneur d'impression");
  assert.equal(body.children[0].className, "courrier-print-area");
  assert.ok(body.children[0].dataset.html.includes("Corps identifiable"));
});

test("printCourrier : au moment de print(), la racine est montée sous body, visible et l'interface est marquée pour être masquée", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps visible.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  let stateAtPrint = null;
  const { win } = createFakeWin({ onPrint: () => {
    stateAtPrint = {
      directChild: body.children[0]?.className,
      runtimeCss: doc.head.children[0]?.textContent,
      printingClass: body.classList.contains("courrier-printing"),
      html: body.children[0]?.dataset.html,
    };
  } });

  await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(stateAtPrint.directChild, "courrier-print-area");
  assert.match(stateAtPrint.runtimeCss, /visibility:\s*visible/);
  assert.match(stateAtPrint.runtimeCss, /position:\s*static\s*!important/);
  assert.equal(stateAtPrint.printingClass, true);
  assert.match(stateAtPrint.html, /Corps visible/);
});

test("printCourrier : requestAnimationFrame disponible — deux passages de rendu attendus avant window.print() (Lot 14D, correctif impression réelle)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc } = createFakeDoc();
  const { win, getPrintCalls, getRafCallCount } = createFakeWin({ withRaf: true });

  const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(result.success, true);
  assert.equal(getRafCallCount(), 2, "deux requestAnimationFrame imbriqués attendus avant l'impression");
  assert.equal(getPrintCalls(), 1, "window.print() appelé une seule fois, après les deux passages de rendu");
});

test("printCourrier : requestAnimationFrame absent (win de test minimal) — impression toujours appelée, sans attente", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc } = createFakeDoc();
  const { win, getPrintCalls } = createFakeWin();

  const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(result.success, true);
  assert.equal(getPrintCalls(), 1, "comportement inchangé quand requestAnimationFrame n'est pas fourni");
});

test("printCourrier : nettoyage du DOM après l'événement afterprint (impression ou annulation)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  const { win, fireAfterPrint } = createFakeWin();

  await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });
  assert.equal(body.children.length, 1, "conteneur présent avant afterprint");
  assert.equal(body.classList.contains("courrier-printing"), true, "interface masquée jusqu'à afterprint");

  fireAfterPrint();

  assert.equal(body.children.length, 0, "conteneur retiré après afterprint");
  assert.equal(body.classList.contains("courrier-printing"), false, "classe temporaire restaurée après impression");
});

test("printCourrier : jamais plus d'un conteneur à la fois, même sans afterprint entre deux appels", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  const { win } = createFakeWin();

  await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });
  await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(body.children.length, 1, "le second appel retire le conteneur du premier avant d'en créer un nouveau");
});

test("printCourrier : erreur de rendu — capturée proprement, conteneur nettoyé, impression jamais appelée", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  const { win, getPrintCalls } = createFakeWin();
  const throwingInsert = () => {
    throw new Error("Erreur de rendu simulée");
  };

  await withNotices(async (notices) => {
    const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: throwingInsert });

    assert.equal(result.success, false);
    assert.match(result.message, /rendu simulée/);
    assert.equal(getPrintCalls(), 0, "impression jamais appelée après une erreur de rendu");
    assert.equal(body.children.length, 0, "conteneur nettoyé malgré l'erreur");
    assert.ok(notices.some((m) => /Erreur/.test(m)));
  });
});

test("printCourrier : image de signature illisible n'empêche pas l'impression", async () => {
  const sigFile = new TFile("Ressources/signature.png", "");
  sigFile.readBinaryShouldFail = true;
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsignature_image: Ressources/signature.png\n", "Corps.");
  const { app } = createFakeVault([sigFile, file]);
  const { doc } = createFakeDoc();
  const { win, getPrintCalls } = createFakeWin();

  const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(result.success, true);
  assert.equal(getPrintCalls(), 1);
});

// --- export DOCX toujours fonctionnel après ce lot ---

test("exportCourrierDocx (Lot 5) reste pleinement fonctionnel après l'ajout de l'impression", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);

  const result = await exportCourrierDocx(app, settings(), file);
  assert.equal(result.success, true);
  assert.ok(app.vault.getAbstractFileByPath(result.path));
});

// --- absence d'API Electron/Node/écriture PDF dans les modules du Lot 6 ---

test("print-render.ts / print-view.ts : aucune API Electron, Node ou écriture PDF directe", async () => {
  const { readFile } = await import("node:fs/promises");
  const base = isCompiledTest ? "../../src/export" : "../src/export";
  for (const name of ["print-render.ts", "print-view.ts"]) {
    const source = await readFile(new URL(`${base}/${name}`, import.meta.url), "utf8");
    assert.ok(!/require\(\s*["']electron["']\s*\)/.test(source), `${name} : aucun require('electron')`);
    assert.ok(!/\bBrowserWindow\b/.test(source), `${name} : aucune référence à BrowserWindow`);
    assert.ok(!/\.remote\b/.test(source), `${name} : aucune référence à electron.remote`);
    assert.ok(!/printToPDF/.test(source), `${name} : aucun appel printToPDF`);
    assert.ok(!/from\s+["']node:fs["']|require\(\s*["']fs["']\s*\)/.test(source), `${name} : aucun accès fs direct`);
    assert.ok(!/child_process/.test(source), `${name} : aucune référence à child_process`);
    assert.ok(!/vault\.adapter\.\w+\(/.test(source), `${name} : aucun appel direct à vault.adapter.*()`);
    assert.ok(!/writeBinary\(.*\.pdf/i.test(source), `${name} : aucune écriture de fichier .pdf`);
  }
});
