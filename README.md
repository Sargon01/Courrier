# Courrier

Courrier permet de rédiger, suivre et exporter des courriers administratifs français depuis des notes Markdown dans Obsidian.

## Fonctionnalités

- Création guidée de courriers.
- Modèles administratif, commercial, particulier/LRAR et note de service.
- Panneau contextuel, suivi des statuts et relances.
- Registre et kanban.
- Carnet de contacts local et modèles de texte Markdown.
- Pièces jointes locales et versions envoyées pour les soumissions.
- Export DOCX et impression / enregistrement PDF sur desktop.
- Données conservées en Markdown et YAML dans le coffre.

## Soumissions avec Feuillets / Submissions with Feuillets

### Français

Dans le **Dossier éditorial** de Feuillets, ouvrez **Composer le dossier** puis **Préparer une soumission**.

- **Lettre générique.** Activez le modèle du projet pour préremplir le texte d’une nouvelle lettre.
- **Lettre Courrier existante.** Sélectionnez la lettre source pour préremplir le destinataire et conserver sa mise en page. Courrier crée une copie indépendante. Une lettre déjà suivie ouvre sa fiche.
- **Sans lettre.** Désactivez le modèle, laissez les lettres Courrier décochées et choisissez les documents. Le formulaire crée une fiche de suivi pour le destinataire ou le portail.

L’annulation du formulaire ramène à la composition en cours. Dans **Aperçu et export**, le dialogue d’impression natif permet d’enregistrer un PDF sous le nom affiché dans **Dossier à envoyer**. L’import manuel reste disponible pour un PDF enregistré ailleurs. Après transmission, **Marquer comme envoyée** vérifie et archive les fichiers dans **Versions envoyées**, puis enregistre le suivi. Les courriers ordinaires restent utilisables avec Courrier seul.

### English

In Feuillets’ **Editorial folder**, choose **Compose packet** and **Prepare a submission**.

- **Generic letter.** Enable the project’s template to fill in the body of a new letter.
- **Existing Courrier letter.** Select the source letter to fill in the recipient and keep its layout. Courrier creates an independent copy. A tracked letter opens its existing record.
- **Without a letter.** Disable the template, leave Courrier letters unselected, and choose the documents. The form creates a tracking record for the recipient or portal.

Cancelling the form returns to the current composition. In **Preview and export**, the native print dialog can save a PDF under the displayed filename in the outgoing folder. Manual import is available for PDFs saved elsewhere. After sending the files, **Mark as sent** verifies and archives them under sent versions, then records the status. Ordinary correspondence works with Courrier alone.

## Installation manuelle

Une release GitHub de Courrier fournit `main.js`, `manifest.json` et `styles.css`. Placez ces trois fichiers dans :

`<votre coffre>/.obsidian/plugins/courrier/`

Rechargez Obsidian, puis activez Courrier dans les plugins communautaires.

## Développement

```sh
npm ci
npm run build
```

Le build génère `main.js` localement. Ce fichier n’est volontairement pas versionné.

## Données et confidentialité

Les données sont stockées localement dans le coffre, en Markdown et YAML. Aucun compte n’est nécessaire, aucune télémétrie n’est collectée et le plugin n’effectue aucun appel réseau. Courrier n’accède volontairement à aucun fichier hors du coffre.

## Compatibilité

- Obsidian 1.13.0 minimum.
- Desktop et mobile pour les fonctions générales.
- L’impression système et l’enregistrement PDF sont indisponibles sur mobile et sont signalés proprement.
- L’export DOCX reste disponible selon les capacités actuelles du plugin.

## Licence

[GPL-3.0-only](LICENSE)
