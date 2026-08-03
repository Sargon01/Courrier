# Courrier

Plugin [Obsidian](https://obsidian.md) pour rédiger, suivre et exporter des courriers administratifs français (administratif officiel, commercial, particulier/LRAR, note de service) directement depuis vos notes.

## Installation manuelle

1. Copier le dossier [`dist/courrier/`](dist/courrier) (ou, à défaut, `main.js`, `manifest.json` et `styles.css` pris individuellement à la racine du dépôt) dans `<votre coffre>/.obsidian/plugins/courrier/`.
2. Recharger Obsidian (ou désactiver/réactiver les plugins communautaires).
3. Activer **Courrier** dans Réglages → Plugins communautaires.

## Principales fonctions

- Panneau latéral lié au courrier actif : résumé, changement de statut, gestion de la relance, export, impression.
- Création guidée d'un courrier (modèle, destinataire, objet, référence, contact facultatif).
- Registre des courriers : recherche, filtres, tri, changement de statut et de relance en ligne.
- Kanban des courriers, une colonne par statut, glisser-déposer pour changer de statut.
- Carnet d'adresses local : créer, modifier, supprimer des contacts, sélectionnables à la création d'un courrier.
- Export DOCX fidèle à la mise en page administrative française.
- Impression / export PDF via la boîte de dialogue d'impression du système.

## Stockage local

Toutes les données vivent dans votre coffre, en frontmatter YAML — courriers et contacts sont de simples notes Markdown, rien n'est envoyé hors du coffre. Dossiers par défaut : contacts dans `Ressources/Contacts`, modèles de texte dans `Ressources/Modeles`, archives dans `Archives`.

## Limites connues

- Reconstruction en cours (voir `RECONSTRUCTION_PLAN.md`) : pas encore de publipostage, d'onglet de réglages, de pièces jointes, ni d'historique complet des changements de statut.
- Version provisoire (`0.1.0`) — non publiée sur le catalogue communautaire Obsidian.
- L'impression dépend de `window.print()` : indisponible dans certains contextes mobiles (le plugin le détecte et le signale proprement plutôt que d'échouer silencieusement).

## Licence

[GPL-3.0-only](LICENSE)
