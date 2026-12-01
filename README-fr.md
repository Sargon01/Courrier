# Courrier

[Lire cette documentation en anglais](README.md)

Courrier est un espace de rédaction, de gestion, de suivi et d’export des correspondances à partir de notes Markdown dans Obsidian. Rédigez des lettres à partir de modèles, tenez un carnet d’adresses, suivez vos envois et vos dates de relance dans un registre ou un kanban, puis exportez vos lettres en DOCX ou en PDF.

Courrier fonctionne indépendamment de Feuillets. L’intégration facultative avec Feuillets permet de composer des dossiers de soumission éditoriale, de les suivre par destinataire ou portail et d’archiver les pièces envoyées.

## Installer Courrier

Courrier nécessite Obsidian **1.13.0 ou une version ultérieure**. Installez-le manuellement depuis GitHub.

1. Téléchargez `main.js`, `manifest.json` et `styles.css` depuis la même version publiée. [Versions publiées de Courrier](https://github.com/Sargon01/Courrier/releases)
2. Créez le dossier `<votre coffre>/.obsidian/plugins/courrier/` et placez-y les trois fichiers. Si vous avez personnalisé le dossier de configuration d’Obsidian, utilisez-le à la place de `.obsidian`.
3. Rechargez Obsidian, puis activez **Courrier** dans **Paramètres → Modules complémentaires**. Désactivez le mode restreint si nécessaire pour activer les modules complémentaires.

## Prendre en main Courrier

L’interface de Courrier utilise des libellés en français, y compris pour les lettres rédigées avec un profil anglophone.

1. Dans les réglages de Courrier, renseignez l’expéditeur par défaut et choisissez, si nécessaire, les dossiers des contacts et des textes types Markdown.
2. Dans la palette de commandes d’Obsidian, sélectionnez **Courrier: Créer un document**. Choisissez le type de document, le pays et la langue du courrier. Renseignez les informations de la lettre, puis rédigez son corps dans la note Markdown. Vous pouvez partir d’un corps vide ou choisir un modèle de texte.
3. Depuis la note ouverte, lancez **Courrier: Ouvrir le panneau** pour modifier les informations de la lettre, associer des pièces jointes du coffre et gérer son statut et sa date de relance.
4. Utilisez **Courrier: Ouvrir les contacts** pour gérer votre carnet d’adresses et réutiliser les coordonnées d’un expéditeur ou d’un destinataire. Accédez au registre et à sa recherche avec **Courrier: Ouvrir le registre** ou l’icône d’enveloppe dans le ruban. Utilisez **Courrier: Ouvrir le kanban** pour voir les lettres par statut. Le registre et le kanban signalent les relances en retard.

## Modèles, mises en page et typographie

Courrier propose quatre types de documents : courrier administratif officiel, courrier commercial, courrier de particulier (y compris les lettres recommandées avec avis de réception) et note de service. Ajoutez vos propres modèles de texte Markdown dans le dossier configuré pour réutiliser le corps de vos lettres.

Le choix du pays et de la langue détermine le profil de présentation, le format de date, les libellés du document et les formules d’appel et de politesse proposées.

| Profil de lettre | Mise en page |
| --- | --- |
| France, français (`fr-FR`) | Présentation française sur A4 |
| Royaume-Uni, anglais (`en-GB`) | Block britannique sur A4 |
| États-Unis, anglais (`en-US`) | US Full Block sur US Letter |
| Allemagne, allemand (`de-DE`) | Mise en page A4 fondée sur la norme DIN 5008 Form B |
| Espagne, espagnol (`es-ES`) | Correspondance espagnole classique sur A4 |
| Turquie, turc (`tr-TR`) | Présentation officielle turque pour les courriers administratifs et présentation turque en bloc pour les autres lettres, toutes deux sur A4 |

Les notes de service utilisent une mise en page A4 dédiée avec les libellés du profil de langue sélectionné. Pour les lettres en français, le DOCX et l’impression appliquent des conventions typographiques françaises comme les apostrophes courbes, les guillemets français et les espaces insécables devant certains signes de ponctuation.

## Export et compatibilité

- **Ordinateur et mobile.** Rédigez et gérez vos lettres, utilisez vos contacts, suivez vos courriers et exportez les lettres en DOCX. Ouvrez une lettre, puis lancez **Courrier: Exporter en .docx** pour enregistrer le fichier dans le coffre.
- **Ordinateur.** Lancez **Courrier: Imprimer / enregistrer en .pdf**. Choisissez une imprimante ou enregistrez le PDF au nom et à l’emplacement choisis dans le dialogue d’impression système. Vérifiez la présence du PDF après l’enregistrement. L’ouverture ou la fermeture du dialogue ne confirme pas l’enregistrement du fichier.
- **Mobile.** Courrier affiche un message si vous tentez d’imprimer ou d’enregistrer un PDF, car l’impression système est indisponible sur mobile.

Le DOCX et l’impression interprètent le corps de la lettre selon les mêmes règles Markdown.

## Soumissions éditoriales avec Feuillets

Avec Courrier 0.2.0 et Feuillets 4.0.0 activés, ouvrez le **Dossier éditorial** du projet dans Feuillets. Sélectionnez **Composer le dossier**, puis **Préparer une soumission**. [Publication de Feuillets 4.0.0](https://github.com/Sargon01/Feuillets/releases/tag/4.0.0) · [Toutes les versions de Feuillets](https://github.com/Sargon01/Feuillets/releases)

- **Lettre générique.** Activez le modèle de lettre du projet pour préremplir le corps d’une nouvelle lettre.
- **Lettre Courrier existante.** Sélectionnez la lettre source pour préremplir le destinataire et conserver sa mise en page. Courrier crée une copie indépendante. Si vous sélectionnez une lettre déjà suivie comme soumission, Courrier ouvre sa fiche existante.
- **Sans lettre.** Désactivez le modèle de lettre, laissez les lettres Courrier décochées et choisissez les documents. Le formulaire crée une fiche de suivi pour le destinataire ou le portail.

Annulez le formulaire pour revenir à la composition en cours. Dans **Aperçu et export**, utilisez le nom et l’emplacement affichés pour enregistrer le PDF dans `Dossier à envoyer`, ou sélectionnez **Intégrer un PDF** pour reprendre un fichier enregistré ailleurs.

Transmettez vous-même le dossier, puis sélectionnez **Marquer comme envoyée**. Courrier contrôle les pièces attendues et vérifie leurs copies dans `Versions envoyées` avant de consigner la date d’envoi. Définissez une date de relance si nécessaire. Utilisez **Dupliquer la soumission** pour reprendre la configuration pour un autre destinataire.

Un projet `.feuil` emporte les lettres, les dossiers à envoyer et les versions envoyées placés dans l’arborescence du projet. Les brouillons résolvent leurs références depuis leur nouvel emplacement. Les archives conservent leurs références historiques. Transférez séparément le carnet d’adresses, les réglages de Courrier et les ressources hors projet, puis activez les deux plugins pour reprendre le suivi.

Les versions antérieures compatibles de Feuillets peuvent encore ouvrir le formulaire avec les pièces sélectionnées et fournir leurs exports DOCX, selon l’API qu’elles exposent.

## Données et confidentialité

Courrier conserve les lettres, les contacts et les informations de suivi localement dans le coffre sous forme de notes Markdown avec des propriétés YAML. Obsidian stocke les réglages de Courrier localement dans le dossier de configuration du coffre. Courrier ne nécessite aucun compte, ne collecte aucune télémétrie et n’effectue aucun appel réseau. Les accès directs du plugin aux fichiers restent limités au coffre.

## Développement

Utilisez **Node 24 LTS**. Le fichier `.nvmrc` fixe la version utilisée pour le développement local et dans GitHub Actions.

```sh
nvm use
npm ci
npm run lint
npm run lint:obsidian
npm test
npm run build
```

Le build génère `main.js` localement à partir des sources. Obsidian charge ce bundle avec `manifest.json` et `styles.css`. Node sert à la validation et à la construction du plugin.

[Guide de validation et de publication](PUBLICATION.md)

## Licence

[Licence publique générale GNU version 3.0 uniquement (GPL-3.0-only)](LICENSE)
