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
