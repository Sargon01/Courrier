# Courrier

Courrier permet de rédiger, suivre et exporter des courriers administratifs français depuis des notes Markdown dans Obsidian.

## Correspondance avec Courrier seul

Créez une lettre à partir d’une note Markdown et choisissez son type, sa langue et son profil de mise en page. Les modèles administratifs, commerciaux, particuliers/LRAR et notes de service restent disponibles. Le panneau contextuel, les contacts locaux, le registre et le kanban servent au suivi des courriers, des pièces jointes, des statuts et des relances.

Le rendu du corps de lettre suit les mêmes règles Markdown en DOCX et à l’impression. Sur ordinateur, choisissez la destination et le nom du PDF dans le dialogue d’impression natif. L’ouverture ou la fermeture du dialogue ne confirme pas l’enregistrement d’un fichier.

## Soumissions avec Feuillets / Submissions with Feuillets

### Français

Le parcours de dossier composite et de suivi par destinataire décrit ici cible **Feuillets 4.0.0, à paraître**. Avec une version installée de Feuillets qui prend en charge ce parcours, ouvrez le **Dossier éditorial** et choisissez **Composer le dossier**, puis **Préparer une soumission**.

- **Lettre générique.** Activez le modèle du projet pour préremplir le texte d’une nouvelle lettre.
- **Lettre Courrier existante.** Sélectionnez la lettre source pour préremplir le destinataire et conserver sa mise en page. Courrier crée une copie indépendante. Une lettre déjà suivie ouvre sa fiche.
- **Sans lettre.** Désactivez le modèle, laissez les lettres Courrier décochées et choisissez les documents. Le formulaire crée une fiche de suivi pour le destinataire ou le portail.

L’annulation du formulaire ramène à la composition en cours. Dans **Aperçu et export**, enregistrez le PDF au nom et au chemin indiqués dans **Dossier à envoyer**, ou choisissez **Intégrer un PDF** pour reprendre un fichier enregistré ailleurs. Transmettez vous-même le dossier. **Marquer comme envoyée** vérifie les pièces et leur copie dans **Versions envoyées** avant d’enregistrer l’envoi. La relance est facultative. **Dupliquer la soumission** reprend la configuration pour un autre destinataire.

Un projet `.feuil` emporte les lettres, dossiers à envoyer et versions envoyées placés dans l’arborescence du projet. Les brouillons résolvent leurs références depuis leur nouvel emplacement. Les archives conservent leurs références historiques. Transférez séparément le carnet d’adresses, les réglages de Courrier et les ressources hors projet, puis activez les deux plugins pour reprendre le suivi.

Une version antérieure compatible de Feuillets peut encore ouvrir le formulaire avec une sélection de pièces et ses exports DOCX. La disponibilité dépend de l’API utilisée par cette version.

### English

The packet composer and recipient tracking described here target **Feuillets 4.0.0, which is not yet released**. With a Feuillets build that supports this workflow, open its **Editorial folder** and choose **Compose packet** and **Prepare a submission**.

- **Generic letter.** Enable the project’s template to fill in the body of a new letter.
- **Existing Courrier letter.** Select the source letter to fill in the recipient and keep its layout. Courrier creates an independent copy. A tracked letter opens its existing record.
- **Without a letter.** Disable the template, leave Courrier letters unselected, and choose the documents. The form creates a tracking record for the recipient or portal.

Cancelling the form returns to the current composition. In **Preview and export**, save the PDF using the displayed name and location in the outgoing folder, or choose **Import PDF** for a file saved elsewhere. Send the packet yourself. **Mark as sent** checks the documents and the archived copies before recording the sent date. You can also record a follow-up date. **Duplicate submission** reuses the configuration for a different recipient.

A `.feuil` package carries letters, outgoing folders and sent versions stored within the project tree. Drafts resolve references from their new location. Archives retain their historical references. Transfer the address book, Courrier settings and resources outside the project separately, then enable both plugins to continue tracking.

An earlier compatible Feuillets build can still open the form with selected attachments and its DOCX export callbacks. Availability depends on the API used by that build. Ordinary correspondence, contacts, tracking and native printing work with Courrier alone.

## Installation manuelle

Une release GitHub de Courrier fournit `main.js`, `manifest.json` et `styles.css`. Placez ces trois fichiers dans :

`<votre coffre>/.obsidian/plugins/courrier/`

Rechargez Obsidian, puis activez Courrier dans les plugins communautaires.

## Développement

Utilisez **Node 24 LTS**. Le fichier `.nvmrc` fixe la version utilisée pour le développement et dans GitHub Actions.

```sh
nvm use
npm ci
npm run lint
npm run lint:obsidian
npm test
npm run build
```

Le build génère `main.js` localement à partir des sources. Obsidian charge ce bundle avec `manifest.json` et `styles.css`. Le runtime de développement sert à la validation et à la construction du plugin.

[Validation et publication](PUBLICATION.md)

## Données et confidentialité

Les données sont stockées localement dans le coffre, en Markdown et YAML. Aucun compte n’est nécessaire, aucune télémétrie n’est collectée et le plugin n’effectue aucun appel réseau. Courrier n’accède volontairement à aucun fichier hors du coffre.

## Compatibilité

- Obsidian 1.13.0 minimum.
- Desktop et mobile pour les fonctions générales.
- L’impression système et l’enregistrement PDF sont indisponibles sur mobile et sont signalés proprement.
- L’export DOCX reste disponible sans Feuillets pour les lettres Courrier.

## Licence

[GPL-3.0-only](LICENSE)
