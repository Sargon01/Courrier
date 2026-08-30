import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice, Platform } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { checkPrintAvailability, preparePrintView, printCourrier } = await import(modulePath("src/export/print-view.js"));
const { buildStandalonePrintDocument } = await import(modulePath("src/export/print-document.js"));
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

function fakeInsertHtml() {}

function createFakeDoc({ withFrameRaf = true, onFramePrint, missingDocument = false } = {}) {
  const documentElement = {
    classNames: new Set(),
    classList: {
      add(name) { documentElement.classNames.add(name); },
      remove(name) { documentElement.classNames.delete(name); },
      contains(name) { return documentElement.classNames.has(name); },
    },
  };
  const body = {
    children: [],
    createEl(tag, options) {
      assert.equal(tag, "iframe");
      const frameListeners = {};
      const frameWindow = createFakeWin({ withRaf: withFrameRaf, withTimers: true, onPrint: onFramePrint });
      const frameDocument = {
        documentElement: { style: { props: {}, setProperty(name, value) { this.props[name] = value; } } },
        fonts: { ready: Promise.resolve() },
        images: [],
      };
      const el = {
        className: options.cls,
        contentDocument: missingDocument ? null : frameDocument,
        contentWindow: frameWindow.win,
        addEventListener(type, listener) {
          (frameListeners[type] ||= []).push(listener);
        },
        remove() {
          const idx = body.children.indexOf(el);
          if (idx !== -1) body.children.splice(idx, 1);
        },
        frameWindow,
      };
      Object.defineProperty(el, "srcdoc", {
        get: () => el._srcdoc || "",
        set: (value) => {
          el._srcdoc = value;
          Promise.resolve().then(() => (frameListeners.load || []).forEach((listener) => listener()));
        },
      });
      this.children.push(el);
      return el;
    },
    appendChild(el) {
      this.children.push(el);
    },
  };
  const doc = {
    documentElement,
    body,
    head: { children: [] },
    importNode(node) { return node; },
  };
  return { doc, body };
}

function createFakeWin({ hasPrint = true, withRaf = false, withTimers = false, onPrint } = {}) {
  const listeners = {};
  let printCalls = 0;
  const rafCalls = [];
  const win = {
    addEventListener(type, listener) {
      (listeners[type] ||= []).push(listener);
    },
    focus() {},
  };
  if (withTimers) {
    win.setTimeout = setTimeout;
    win.clearTimeout = clearTimeout;
  }
  if (hasPrint) {
    win.print = () => {
      printCalls += 1;
      onPrint?.();
    };
  }
  if (withRaf) {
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
    assert.deepEqual(checkPrintAvailability(), { available: true });
  } finally {
    Platform.isMobile = previous;
  }
});

test("checkPrintAvailability : indisponible sur mobile, message explicite", () => {
  const previous = Platform.isMobile;
  Platform.isMobile = true;
  try {
    const result = checkPrintAvailability();
    assert.equal(result.available, false);
    assert.match(result.reason, /mobile/i);
  } finally {
    Platform.isMobile = previous;
  }
});

test("checkPrintAvailability : desktop ne dépend pas de window.print principal", () => {
  const previous = Platform.isMobile;
  Platform.isMobile = false;
  try {
    assert.deepEqual(checkPrintAvailability(), { available: true });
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

test("preparePrintView : utilise le même profil international que l'export DOCX", async () => {
  const file = letterFile(
    "Demande.md",
    "modele: commercial\nlocale: en-US\nobjet: Request\nref: ABC-12\npj: document.pdf\nsuivi_par: Jane Doe\nlieu: New York\ndate: August 30, 2026\n",
    "Re: John's request?"
  );
  const { app } = createFakeVault([file]);
  const result = await preparePrintView(app, settings(), file);
  assert.equal(result.success, true);
  assert.ok(result.html.includes("Re:"));
  assert.ok(result.html.includes("Ref:"));
  assert.ok(result.html.includes("Enclosures:"));
  assert.ok(result.html.includes("Contact: Jane Doe"));
  assert.ok(result.html.includes("New York, August 30, 2026"));
  assert.ok(result.html.includes("John&#39;s request?"));
});

test("preparePrintView : champ requis manquant bloque la préparation, aucun HTML produit", async () => {
  const file = letterFile("Demande.md", "modele: administratif\n", "Corps.");
  const { app } = createFakeVault([file]);

  const result = await preparePrintView(app, settings(), file);

  assert.equal(result.success, false);
  assert.match(result.message, /Objet/);
  assert.equal(result.html, undefined);
});

test("buildStandalonePrintDocument : produit un document autonome complet", () => {
  const html = buildStandalonePrintDocument("<div>Test</div>");
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<meta charset="utf-8">/i);
  assert.match(html, /<style>/i);
  assert.match(html, /@page/);
  assert.match(html, /<div>Test<\/div>/);
  assert.doesNotMatch(html, /!important/);
  assert.doesNotMatch(html, /<script\b/i);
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

test("printCourrier : courrier valide — un iframe créé, impression isolée appelée une seule fois", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps identifiable.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  const { win, getPrintCalls } = createFakeWin();

  const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(result.success, true);
  assert.equal(getPrintCalls(), 0, "window.print() principal jamais appelé");
  assert.equal(body.children.length, 1, "un seul conteneur d'impression");
  assert.equal(body.children[0].className, "courrier-print-frame");
  assert.equal(body.children[0].frameWindow.getPrintCalls(), 1);
  assert.ok(body.children[0].srcdoc.includes("Corps identifiable"));
});

test("printCourrier : au moment de print(), seul le document iframe autonome est imprimé", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps visible.");
  const { app } = createFakeVault([file]);
  let stateAtPrint = null;
  const { doc, body } = createFakeDoc({ onFramePrint: () => {
    const frame = body.children[0];
    stateAtPrint = {
      stillPresent: body.children.includes(frame),
      srcdoc: frame.srcdoc,
      principalClassCount: doc.documentElement.classNames.size,
    };
  } });
  const { win } = createFakeWin();

  await printCourrier(app, settings(), file, { doc, win });

  const frame = body.children[0];
  assert.equal(frame.className, "courrier-print-frame");
  assert.equal(frame.frameWindow.getPrintCalls(), 1);
  assert.equal(stateAtPrint.stillPresent, true);
  assert.match(stateAtPrint.srcdoc, /^<!doctype html>/i);
  assert.match(stateAtPrint.srcdoc, /<style>/i);
  assert.match(stateAtPrint.srcdoc, /courrier-print-page/);
  assert.match(stateAtPrint.srcdoc, /Corps visible/);
  assert.equal(stateAtPrint.principalClassCount, 0);
});

test("printCourrier : le document autonome reçoit les marges historiques communes", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  const { win } = createFakeWin();
  await printCourrier(app, settings({ marginDxa: "1417" }), file, { doc, win });
  const srcdoc = body.children[0].srcdoc;
  assert.match(srcdoc, /@page \{ size: 210mm 297mm; margin: [\d.]+mm [\d.]+mm [\d.]+mm [\d.]+mm;/);
  assert.ok(!srcdoc.includes("margin: 2cm"));
});

test("printCourrier : applique la typographie dynamique avec setCssProps", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  let propsAtPrint = null;
  const { win } = createFakeWin({
    onPrint: () => { propsAtPrint = { ...body.children[0].contentDocument.documentElement.style.props }; },
  });

  await printCourrier(app, settings({ fontFamily: "Times New Roman", fontSize: "24" }), file, { doc, win, insertHtml: fakeInsertHtml });

  propsAtPrint = body.children[0].contentDocument.documentElement.style.props;
  assert.deepEqual(propsAtPrint, {
    "--courrier-print-font-family": "Times New Roman",
    "--courrier-print-font-size": "12pt",
  });
});

test("printCourrier : typographie invalide utilise les valeurs par défaut", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  let propsAtPrint = null;
  const { win } = createFakeWin({
    onPrint: () => { propsAtPrint = { ...body.children[0].contentDocument.documentElement.style.props }; },
  });

  await printCourrier(app, settings({ fontFamily: "", fontSize: "invalide" }), file, { doc, win, insertHtml: fakeInsertHtml });

  propsAtPrint = body.children[0].contentDocument.documentElement.style.props;
  assert.deepEqual(propsAtPrint, {
    "--courrier-print-font-family": "Garamond",
    "--courrier-print-font-size": "11pt",
  });
});

test("printCourrier : requestAnimationFrame disponible — deux passages de rendu attendus avant window.print() (Lot 14D, correctif impression réelle)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc({ withFrameRaf: true });
  const { win, getPrintCalls } = createFakeWin();

  const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(result.success, true);
  assert.equal(getPrintCalls(), 0, "window.print() principal jamais appelé");
  assert.equal(body.children[0].frameWindow.getRafCallCount(), 2, "deux requestAnimationFrame de l'iframe attendus");
  assert.equal(body.children[0].frameWindow.getPrintCalls(), 1, "frameWin.print() appelé exactement une fois");
});

test("printCourrier : requestAnimationFrame absent (win de test minimal) — impression toujours appelée, sans attente", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc({ withFrameRaf: false });
  const { win, getPrintCalls } = createFakeWin();

  const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(result.success, true);
  assert.equal(getPrintCalls(), 0, "window.print() principal jamais appelé");
  assert.equal(body.children[0].frameWindow.getPrintCalls(), 1, "frameWin.print() appelé une seule fois");
});

test("printCourrier : nettoyage du DOM après l'événement afterprint (impression ou annulation)", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc();
  const { win } = createFakeWin();

  await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });
  assert.equal(body.children.length, 1, "iframe présent avant afterprint");

  body.children[0].frameWindow.fireAfterPrint();

  assert.equal(body.children.length, 0, "iframe retiré après afterprint");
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

test("printCourrier : document iframe manquant — échec propre et iframe nettoyé", async () => {
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\n", "Corps.");
  const { app } = createFakeVault([file]);
  const { doc, body } = createFakeDoc({ missingDocument: true });
  const { win, getPrintCalls } = createFakeWin();

  await withNotices(async (notices) => {
    const result = await printCourrier(app, settings(), file, { doc, win });

    assert.equal(result.success, false);
    assert.match(result.message, /document autonome/i);
    assert.equal(getPrintCalls(), 0, "impression jamais appelée après une erreur de rendu");
    assert.equal(body.children.length, 0, "conteneur nettoyé malgré l'erreur");
    assert.ok(notices.some((m) => /Impression impossible/.test(m)));
  });
});

test("printCourrier : image de signature illisible n'empêche pas l'impression", async () => {
  const sigFile = new TFile("Ressources/signature.png", "");
  sigFile.readBinaryShouldFail = true;
  const file = letterFile("Demande.md", "modele: administratif\nobjet: Test\nsignature_image: Ressources/signature.png\n", "Corps.");
  const { app } = createFakeVault([sigFile, file]);
  const { doc, body } = createFakeDoc();
  const { win, getPrintCalls } = createFakeWin();

  const result = await printCourrier(app, settings(), file, { doc, win, insertHtml: fakeInsertHtml });

  assert.equal(result.success, true);
  assert.equal(getPrintCalls(), 0, "window.print() principal jamais appelé");
  assert.equal(body.children[0].frameWindow.getPrintCalls(), 1);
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
