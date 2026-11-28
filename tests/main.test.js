import assert from "node:assert/strict";
import test from "node:test";

const isCompiledTest = import.meta.url.includes("/.test-dist/");
const compiledModule = (path) => new URL(`../.test-dist/${path}`, import.meta.url).href;
const modulePath = (path) => isCompiledTest ? `../${path}` : compiledModule(path);

const { Notice, Platform } = await import(isCompiledTest ? "obsidian" : compiledModule("node_modules/obsidian/index.js"));
const { default: CourrierPlugin } = await import(modulePath("src/main.js"));
const { VIEW_TYPE_COURRIER_PANEL } = await import(modulePath("src/views/courrier-panel-view.js"));
const { VIEW_TYPE_COURRIER_REGISTRE } = await import(modulePath("src/views/courrier-registre-view.js"));
const { createFakeVault, TFile } = await import("./helpers/fake-vault.js");

function createPlugin(activeFile, { withLeafSupport = false } = {}) {
  const { app: vaultApp } = createFakeVault(activeFile ? [activeFile] : []);
  const workspace = { getActiveFile: () => activeFile };
  if (withLeafSupport) {
    const leaves = [];
    const revealed = [];
    const makeLeaf = (type) => {
      const leaf = { state: { type }, async setViewState(state) { leaf.state = state; if (!leaves.includes(leaf)) leaves.push(leaf); } };
      leaves.push(leaf);
      return leaf;
    };
    const rightLeaf = makeLeaf(VIEW_TYPE_COURRIER_PANEL);
    Object.assign(workspace, {
      getLeavesOfType: (type) => leaves.filter((leaf) => leaf.state.type === type),
      getRightLeaf: () => {
        return rightLeaf;
      },
      getLeaf: () => makeLeaf(VIEW_TYPE_COURRIER_REGISTRE),
      revealLeaf: async (leaf) => {
        revealed.push(leaf);
      },
      _revealed: revealed,
    });
  }
  const app = { ...vaultApp, workspace };
  const plugin = new CourrierPlugin(app, { id: "courrier" });
  return plugin;
}

function withNotices(fn) {
  const notices = [];
  const previous = Notice.onCreate;
  Notice.onCreate = (m) => notices.push(m);
  return Promise.resolve(fn(notices)).finally(() => {
    Notice.onCreate = previous;
  });
}

/** Simule un `window.print` minimal — nécessaire pour que
 * `checkPrintAvailability()` (appelée sans argument par `main.ts`, donc
 * sans injection possible depuis un test) ne conclue pas systématiquement
 * à une plateforme sans impression dans l'environnement Node de test, ce
 * qui masquerait les gardes de fichier qu'on cherche justement à tester
 * ici. Restauré dans tous les cas via `finally`. */
function withFakeWindow(fn) {
  const previous = globalThis.window;
  globalThis.window = { print: () => {}, addEventListener: () => {} };
  return Promise.resolve(fn()).finally(() => {
    globalThis.window = previous;
  });
}

test("commande 'export-docx' : enregistrée au chargement, sans répéter le nom du plugin", async () => {
  const plugin = createPlugin(null);
  await plugin.onload();
  const command = plugin._commands.find((c) => c.id === "export-docx");
  assert.ok(command, "la commande doit être enregistrée");
  assert.equal(command.name, "Exporter en .docx");
});

test("commande 'export-docx' : aucun courrier actif — message clair, aucune tentative d'export", async () => {
  const plugin = createPlugin(null);
  await plugin.onload();
  const command = plugin._commands.find((c) => c.id === "export-docx");

  await withNotices(async (notices) => {
    await command.callback();
    assert.ok(notices.some((m) => /[Aa]ucun courrier actif/.test(m)));
  });
});

test("commande 'export-docx' : fichier actif non Markdown — message clair, aucune tentative d'export", async () => {
  const image = new TFile("photo.png", "");
  const plugin = createPlugin(image);
  await plugin.onload();
  const command = plugin._commands.find((c) => c.id === "export-docx");

  await withNotices(async (notices) => {
    await command.callback();
    assert.ok(notices.some((m) => /pas un courrier Markdown/.test(m)));
  });
});

test("commande 'print-pdf' : enregistrée au chargement, nom conforme (casse de phrase, sans le nom du plugin)", async () => {
  const plugin = createPlugin(null);
  await plugin.onload();
  const command = plugin._commands.find((c) => c.id === "print-pdf");
  assert.ok(command);
  assert.equal(command.name, "Imprimer / enregistrer en .pdf");
});

test("commande 'print-pdf' : aucun courrier actif — message clair", async () => {
  const plugin = createPlugin(null);
  await plugin.onload();

  await withFakeWindow(() =>
    withNotices(async (notices) => {
      await plugin.printActiveFile();
      assert.ok(notices.some((m) => /[Aa]ucun courrier actif/.test(m)));
    })
  );
});

test("commande 'print-pdf' : fichier actif non Markdown — message clair", async () => {
  const image = new TFile("photo.png", "");
  const plugin = createPlugin(image);
  await plugin.onload();

  await withFakeWindow(() =>
    withNotices(async (notices) => {
      await plugin.printActiveFile();
      assert.ok(notices.some((m) => /pas un courrier Markdown/.test(m)));
    })
  );
});

test("commande 'print-pdf' : sur mobile, message explicite avant même de regarder le fichier actif", async () => {
  const previous = Platform.isMobile;
  Platform.isMobile = true;
  try {
    // Un fichier valide EST actif : si le message mobile apparaissait
    // quand même, cela prouve qu'il est vérifié avant la garde de fichier.
    const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
    const plugin = createPlugin(file);
    await plugin.onload();

    await withNotices(async (notices) => {
      await plugin.printActiveFile();
      assert.ok(notices.some((m) => /mobile/i.test(m)));
    });
  } finally {
    Platform.isMobile = previous;
  }
});

test("commande 'print-pdf' : fichier actif Markdown valide déclenche l'impression réelle (window/document simulés pour ce test uniquement)", async () => {
  // main.ts appelle printCourrier() sans injecter doc/win explicitement —
  // en usage réel dans Obsidian (un vrai navigateur), window/document
  // existent nativement. Ce test simule ce contexte via un global minimal,
  // restauré dans le `finally` pour ne jamais fuiter vers d'autres tests.
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousDOMParser = globalThis.DOMParser;
  let printCalls = 0;
  const body = {
    children: [],
    appendChild(el) { this.children.push(el); },
    querySelector() { return null; },
  };
  globalThis.document = {
    body,
    createElement() {
      return { className: "", children: [], appendChild() {}, remove() {} };
    },
    importNode(n) { return n; },
  };
  globalThis.window = {
    print() { printCalls += 1; },
    addEventListener() {},
  };
  // defaultInsertHtml (print-view.ts) utilise `new DOMParser()`, une autre
  // API globale absente de Node — simulée ici aussi, pour ce test only.
  globalThis.DOMParser = class {
    parseFromString() {
      return { body: { childNodes: [] } };
    }
  };

  try {
    const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
    const plugin = createPlugin(file);
    await plugin.onload();

    await plugin.printActiveFile();

    assert.equal(printCalls, 1, "window.print() doit avoir été appelé");
  } finally {
    globalThis.window = previousWindow;
    globalThis.document = previousDocument;
    globalThis.DOMParser = previousDOMParser;
  }
});

test("commande 'export-docx' : fichier actif Markdown valide déclenche l'export réel", async () => {
  // command.callback() est volontairement fire-and-forget (synchrone,
  // convention Obsidian standard pour Command.callback — voir main.ts) :
  // on ne peut donc pas l'attendre pour vérifier la fin de l'export
  // asynchrone. `private` en TypeScript n'existe qu'à la compilation ; la
  // méthode reste appelable depuis ce test JS compilé, ce qui permet de
  // l'attendre directement.
  const file = new TFile("Demande.md", "---\nmodele: administratif\nobjet: Test\n---\n\nCorps.");
  const plugin = createPlugin(file);
  await plugin.onload();

  await withNotices(async (notices) => {
    await plugin.exportActiveFileAsDocx();
    assert.ok(notices.some((m) => m.includes("Demande.docx")), "le message de réussite doit apparaître");
  });
});

// --- panneau Courrier (Lot 7) : enregistrement, ruban, commande dédiée ---

test("CourrierPanelView : la vue est enregistrée au chargement du plugin", async () => {
  const plugin = createPlugin(null);
  await plugin.onload();
  assert.ok(plugin._views?.[VIEW_TYPE_COURRIER_PANEL], "registerView doit avoir été appelé pour le panneau Courrier");
});

test("Ruban : une icône 'mail' ouvre le registre Courrier", async () => {
  const plugin = createPlugin(null, { withLeafSupport: true });
  await plugin.onload();

  const ribbonIcon = plugin._ribbonIcons.find((i) => i.icon === "mail");
  assert.ok(ribbonIcon, "l'icône de ruban 'mail' doit être enregistrée");

  ribbonIcon.callback();
  await Promise.resolve(); // laisse activateCourrierPanel (fire-and-forget) s'exécuter

  assert.equal(plugin.app.workspace._revealed.length, 1, "le ruban doit révéler le registre");
  assert.equal(plugin.app.workspace._revealed[0].state.type, VIEW_TYPE_COURRIER_REGISTRE);
});

test("commande 'open-panel' : ouvre le panneau Courrier, casse de phrase, sans le nom du plugin", async () => {
  const plugin = createPlugin(null, { withLeafSupport: true });
  await plugin.onload();

  const command = plugin._commands.find((c) => c.id === "open-panel");
  assert.ok(command);
  assert.equal(command.name, "Ouvrir le panneau");

  command.callback();
  await Promise.resolve();

  assert.equal(plugin.app.workspace._revealed.length, 1);
});

test("Ruban et commande panneau : les deux entrées restent disponibles", async () => {
  const plugin = createPlugin(null, { withLeafSupport: true });
  await plugin.onload();

  const ribbonIcon = plugin._ribbonIcons.find((i) => i.icon === "mail");
  const command = plugin._commands.find((c) => c.id === "open-panel");

  ribbonIcon.callback();
  await Promise.resolve();
  command.callback();
  await Promise.resolve();

  const revealed = plugin.app.workspace._revealed;
  assert.equal(revealed.length, 2, "deux activations, mais...");
  assert.notEqual(revealed[0], revealed[1], "le registre et le panneau ont chacun leur rôle");
  assert.equal(revealed[0].state.type, VIEW_TYPE_COURRIER_REGISTRE);
  assert.equal(revealed[1].state.type, VIEW_TYPE_COURRIER_PANEL);
});

test("API publique : expose la lecture des soumissions de façon additive", async () => {
  const plugin = createPlugin(null);
  await plugin.onload();
  assert.equal(typeof plugin.api.createSubmissionDraft, "function");
  assert.equal(typeof plugin.api.exportSubmissionDocx, "function");
  assert.equal(typeof plugin.api.markSubmissionAsSent, "function");
  assert.equal(typeof plugin.api.listProjectSubmissions, "function");
  assert.deepEqual(await plugin.api.listProjectSubmissions("Projet/Edition"), []);
});

// --- "Nouveau courrier" (Lot 8) : commande dédiée ---

test("commande 'new-letter' : enregistrée, sans répéter le nom du plugin dans le libellé", async () => {
  const plugin = createPlugin(null);
  await plugin.onload();

  const command = plugin._commands.find((c) => c.id === "new-letter");
  assert.ok(command, "la commande de création doit être enregistrée");
  assert.doesNotMatch(command.name, /Courrier/, "le nom affiché ne doit pas répéter le nom du plugin");
});

test("commande 'new-letter' : ouvre bien la modale de création (aucune erreur au déclenchement)", async () => {
  const plugin = createPlugin(null);
  await plugin.onload();
  const command = plugin._commands.find((c) => c.id === "new-letter");

  assert.doesNotThrow(() => command.callback());
});
