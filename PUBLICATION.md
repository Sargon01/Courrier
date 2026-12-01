# Validation et publication de Courrier

## Environnement

Le développement, les tests et GitHub Actions utilisent Node 24 LTS. `.nvmrc` fixe la version exacte. Le fichier `package-lock.json` fixe les dépendances installées par `npm ci`. Les tests du panneau utilisent `Promise.withResolvers()`.

```sh
nvm install
nvm use
npm ci
npm run lint
npm run lint:obsidian
npm test
npm run build
npm audit
npm audit --omit=dev
git diff --check
```

`npm run lint` inclut TypeScript et les contrôles CSS, TypeScript et métadonnées propres au dépôt. Le bundle reste destiné au runtime d’Obsidian. La version minimale est **1.13.0** et le manifeste autorise ordinateur et mobile. Le PDF utilise le dialogue d’impression sur ordinateur.

## CI et artefacts

La CI valide Courrier seul sur les pushes et les demandes de fusion vers `main`. Pour une publication, le workflow part du commit associé à l’événement de tag. Le nom du tag doit correspondre exactement à la version du manifeste, par exemple `0.2.0`. La vérification contrôle aussi le paquet npm, le lockfile et la compatibilité dans `versions.json`.

Le job de build valide et atteste `main.js`, `manifest.json` et `styles.css` avec GitHub Artifact Attestations. Le job de publication récupère ces mêmes fichiers et crée la release sur le tag existant. L’accès en écriture au contenu du dépôt est réservé au job de publication. Les permissions OIDC et d’attestation appartiennent au job qui produit les fichiers.

## Audit de l’outillage pour 0.2.0

| Outil ou chaîne | Avant | Après | Exposition |
|---|---|---|---|
| `cross-spawn` via ESLint | 7.0.6, critique | 7.1.2 | Lancement de processus par l’outillage. L’avis vise les fichiers batch Windows. Les jobs proposés tournent sur Linux. |
| `brace-expansion` via `minimatch` | 1.1.18, 2.1.4 et 5.0.9, élevée | 1.1.22, 2.1.8 et 5.1.2 | Développement et lint. L’avis concerne les motifs de fichiers traités par l’outil. |
| `fast-uri` via Ajv et la validation de schémas | 3.1.5, élevée | 3.1.9 | Interprétation d’URI dans la chaîne de validation de l’outillage. |
| `js-yaml` via ESLint | 4.3.1, élevée | 4.3.2 | Analyse de YAML par l’outillage. Le lecteur de frontmatter de Courrier reste indépendant. |
| ESLint et TypeScript-ESLint | Signalements modérés | Versions résolues dans les plages existantes | Analyse du dépôt pendant le lint. |
| Chaînes restantes de `eslint-plugin-obsidianmd` | Signalements modérés | 7 entrées modérées | Développement uniquement. `minimatch` reste transitivement en 8.x et 9.x, et les paquets de typage Obsidian imposent `moment` 2.29.4. |

Les sept entrées résiduelles sont `minimatch`, `eslint-plugin-n`, `eslint-plugin-json-schema-validator`, `@microsoft/eslint-plugin-sdl`, `eslint-plugin-obsidianmd`, `moment` et `obsidian`. Le lint traite les fichiers et motifs du dépôt. Courrier ne distribue pas ces paquets d’outillage avec ses artefacts. La correction proposée par npm pour la chaîne résiduelle implique une sortie de la plage de compatibilité actuelle du linter Obsidian. Le paquet de typage `obsidian` reste épinglé à `1.13.1`.

L’audit complet passe de **19 à 7** entrées signalées. L’audit des dépendances de production reste à **0**. Avec le lockfile 0.2.0, l’audit complet retourne encore un statut non nul pour les avis modérés.
