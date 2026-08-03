/* Configuration ESLint qui reproduit EN LOCAL la revue automatisée du
   tableau de bord développeur d'Obsidian (community.obsidian.md).
   À lancer avant chaque soumission :

       npm run lint:obsidian

   Elle n'est pas chargée automatiquement par ESLint : le nom de fichier ne
   correspond pas au motif `eslint.config.*`, et c'est volontaire.
   `eslint.config.mjs` (le lint courant, `npm run lint`) doit rester
   chargeable sans dépendances installées — un `import` vers un paquet
   absent fait planter ESLint au chargement de la config, avant même
   d'analyser un fichier.

   Deux pièges qui font silencieusement rendre « 0 problème » :
   - `obsidianmd/no-unsupported-api` lit les annotations `@since` de
     `obsidian.d.ts` et les compare au `minAppVersion` de `manifest.json` :
     il faut donc le paquet `obsidian` installé ET le manifeste à la racine ;
   - cette règle ne fait pas partie de `recommended`, elle est activée
     explicitement ci-dessous.

   Pattern repris tel quel du dépôt sœur Feuillets (même auteur), où il a
   déjà servi à corriger plusieurs remarques réelles de la revue Obsidian
   avant soumission. */

import tsparser from "@typescript-eslint/parser";
import obsidianmd from "eslint-plugin-obsidianmd";

export default [
  {
    ignores: ["main.js", "main.js.map", "node_modules/", ".test-dist/", "coverage/"],
  },
  ...obsidianmd.configs.recommended,
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parser: tsparser,
      parserOptions: { project: "./tsconfig.json" },
    },
    rules: {
      "obsidianmd/no-unsupported-api": "error",
      // Voir la note détaillée dans le fichier équivalent de Feuillets :
      // le scope-manager de @typescript-eslint analyse chaque fichier
      // isolément et produit des faux positifs sur les identifiants
      // globaux inter-fichiers ; `tsc -noEmit` (déjà lancé par `npm run
      // lint`/`build`) couvre exhaustivement ce que `no-undef` ne fait
      // qu'approximer.
      "no-undef": "off",
    },
  },
];
