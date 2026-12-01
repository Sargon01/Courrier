# Changelog

## [0.2.2] - Non publié

- Remplacement de `String.matchAll()` par `RegExp.exec()` pour assurer la compatibilité ES2019 et supprimer les avertissements de typage du scanner Obsidian. Le rendu Markdown reste identique.

## [0.2.1] - Non publié

- Documentation en anglais et en français.
- Description anglaise du manifeste pour l’annuaire communautaire d’Obsidian.

## [0.2.0] - 2026-12-01

### Courriers et mise en page

- Choisissez la langue et le profil de présentation d’une lettre. Les réglages de mise en page et les formulations éditoriales suivent la locale de la lettre.
- Les exports DOCX et PDF partagent l’interprétation du Markdown de la lettre. Les règles de mise en forme sont communes aux deux sorties.
- Le PDF passe par le dialogue d’impression natif sur ordinateur. Le rendu d’impression et les garde-fous du coffre ont été renforcés.

### Contacts et suivi

- Retrouvez la correspondance, les contacts, le registre et le kanban dans un espace de navigation commun. Le registre ajoute une vue d’ensemble du suivi.
- Le panneau contextuel évite les rendus concurrents et préserve le texte en cours de modification pendant les actualisations.

### Soumissions éditoriales

- Avec la future version Feuillets 4.0.0, préparez un dossier par destinataire ou portail à partir du compositeur. Utilisez un modèle générique, réutilisez une lettre Courrier ou préparez le dossier sans lettre. Une lettre source reste disponible pour d’autres envois.
- Retrouvez les pièces attendues et l’état du dossier, puis consignez la date d’envoi et, si nécessaire, la date de relance. La duplication reprend la configuration pour un autre destinataire.
- Le passage à l’état envoyé vérifie le dossier et la copie archivée. Un échec laisse la soumission récupérable et les versions précédentes sont conservées. Les brouillons suivent les chemins mis à jour lors des déplacements pris en charge.
- Le parcours historique de sélection des pièces et la génération DOCX fournie par Feuillets restent accessibles aux versions compatibles qui exposent ces fonctions.

### Installation et compatibilité

- Courrier 0.2.0 requiert Obsidian 1.13.0. Les fonctions générales restent accessibles sur ordinateur et mobile. L’impression et l’enregistrement PDF nécessitent un ordinateur.
- La distribution manuelle utilise `main.js`, `manifest.json` et `styles.css`. Le bundle de production est généré au build.

## [0.1.0] - 2026-08-03

- Première reconstruction TypeScript publiée sur GitHub.
- Base initiale de Courrier.
