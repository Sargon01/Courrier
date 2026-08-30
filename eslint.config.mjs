// Globals listés à la main plutôt qu'importés du paquet npm "globals" :
// si le scanner d'un service tiers (ex. la revue automatisée d'Obsidian)
// clone le dépôt et lance eslint sans `npm install` au préalable, un
// `import` vers une dépendance non installée fait planter le chargement
// de la config elle-même — avant même d'analyser un seul fichier source.
import tsParser from "@typescript-eslint/parser";

const sharedGlobals = {
  // Browser (Courrier n'a plus aucune dépendance Electron — voir esbuild.config.mjs)
  window: "readonly",
  document: "readonly",
  navigator: "readonly",
  fetch: "readonly",
  URL: "readonly",
  URLSearchParams: "readonly",
  TextDecoder: "readonly",
  TextEncoder: "readonly",
  Blob: "readonly",
  AbortController: "readonly",
  DOMParser: "readonly",
  performance: "readonly",
  crypto: "readonly",
  Event: "readonly",
  HTMLElement: "readonly",
  Element: "readonly",
  HTMLInputElement: "readonly",
  HTMLTextAreaElement: "readonly",
  HTMLSelectElement: "readonly",
  Node: "readonly",
  DataView: "readonly",
  Uint8Array: "readonly",
  ArrayBuffer: "readonly",
  requestAnimationFrame: "readonly",
  cancelAnimationFrame: "readonly",
  getComputedStyle: "readonly",
  // Node (scripts CLI, config esbuild — jamais dans src/ à l'exécution)
  require: "readonly",
  module: "readonly",
  process: "readonly",
  __dirname: "readonly",
  __filename: "readonly",
  global: "readonly",
  // Timers / console
  console: "readonly",
  setTimeout: "readonly",
  clearTimeout: "readonly",
  setInterval: "readonly",
  clearInterval: "readonly",
  queueMicrotask: "readonly",
  globalThis: "readonly",
};

const dummyRule = { create: () => ({}) };

export default [
  {
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
  },
  {
    ignores: ["main.js", "main.js.map", "node_modules/", ".test-dist/", "coverage/"],
  },
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: "./tsconfig.json",
      },
      globals: sharedGlobals,
    },
  },
  {
    files: ["src/**/*.js", "scripts/**/*.mjs", "tests/**/*.js", "esbuild.config.mjs"],
    plugins: {
      "@typescript-eslint": {
        rules: {
          "no-require-imports": dummyRule,
          "no-this-alias": dummyRule,
        },
      },
      import: {
        rules: {
          "no-extraneous-dependencies": dummyRule,
        },
      },
    },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: sharedGlobals,
    },
    rules: {
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-undef": "warn",
    },
  },
];
