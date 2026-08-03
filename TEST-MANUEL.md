# Test manuel — Courrier à côté de Feuillets (Lot 13)

Parcours réel dans Obsidian, pas dans les tests Node. Vérifie en particulier les points qui avaient échoué au test réel précédent : expéditeur, impression, détection des courriers, lisibilité du panneau et du kanban.

1. Copier `dist/courrier/` dans `<coffre>/.obsidian/plugins/courrier/`.
2. Recharger Obsidian (ou décocher/recocher « Plugins communautaires »).
3. Activer **Courrier** dans la liste des plugins.
4. Vérifier que **Feuillets** apparaît toujours comme actif, sans erreur dans la console (Ctrl/Cmd+Maj+I).
5. Ouvrir une note Feuillets ordinaire (fiche personnage, note de manuscrit, etc.) et ouvrir le panneau Courrier (icône enveloppe du ruban) → vérifier qu'il affiche bien « Ce fichier n'est pas un courrier », jamais un résumé de courrier vide.
6. Réglages → **Courrier** → section « Expéditeur par défaut » → renseigner nom, adresse, code postal, ville, lieu de signature → enregistrer.
7. Commande « Ouvrir les contacts » → créer un contact avec nom, adresse, code postal, ville.
8. Commande « Créer un document » → type Administratif → vérifier que le champ Expéditeur est déjà prérempli avec l'identité des réglages → choisir le contact créé à l'étape 7 dans le sélecteur Contact → vérifier que le destinataire se remplit → compléter l'objet → créer.
9. Dans le corps du courrier créé, écrire quelques lignes de texte.
10. Ouvrir le panneau Courrier → vérifier les sections Document / Expéditeur / Destinataire / Suivi / Actions, la lisibilité générale, et que les champs Expéditeur/Destinataire sont bien modifiables.
11. Depuis le panneau, exporter en DOCX → ouvrir le fichier `.docx` produit → vérifier que l'expéditeur y apparaît.
12. Depuis le panneau, cliquer « Imprimer / enregistrer en PDF » → vérifier que la boîte de dialogue d'impression du système s'ouvre avec le contenu complet du courrier visible (pas une page blanche ni tronquée) → annuler ou enregistrer en PDF.
13. Depuis le panneau, changer le statut du courrier.
14. Commande « Ouvrir le registre » → vérifier que le courrier apparaît avec le statut à jour.
15. Commande « Ouvrir le kanban » → vérifier qu'une colonne sans courrier affiche « Aucun courrier » plutôt que de rester vide et silencieuse → glisser-déposer la carte du courrier dans une autre colonne → vérifier que le statut change.
16. Rouvrir la note Feuillets ordinaire de l'étape 5 → vérifier une dernière fois qu'elle n'apparaît ni dans le registre ni dans le kanban.
17. Désactiver Courrier, puis le réactiver → vérifier que tout redevient fonctionnel et que Feuillets n'a été affecté à aucun moment.

## Câblage Feuillets ↔ Courrier (Lot 14D)

Parcours réel ouvrant un projet Feuillets existant (dossier `Edition` déjà présent, sans accent) et vérifiant la soumission éditoriale de bout en bout. À refaire aussi sur un projet dont le dossier s'appelle encore `Édition` (accentué, ancien projet) pour confirmer que le nom réel est toujours réutilisé tel quel.

18. Ouvrir un projet Feuillets existant qui a déjà un dossier `Edition` (ou `Édition`) à sa racine, avec au moins un document éditorial (Synopsis, Note d'intention…) et un manuscrit exporté quelque part dans le projet.
19. Dans la vue « Documents éditoriaux » de Feuillets, vérifier qu'un bouton **Soumettre** (icône d'envoi) est visible dans la barre d'outils, à côté du bouton de création de document.
20. Ouvrir la palette de commandes → vérifier que la commande de préparation de soumission est toujours listée et fonctionne (le bouton n'est qu'un raccourci, pas un second chemin).
21. Cliquer sur **Soumettre** → dans la modale Courrier qui s'ouvre, vérifier que le dossier de destination proposé est `<Edition ou Édition — nom réel du projet>/Soumissions`, jamais un dossier `Édition` accentué reconstruit si le projet utilise `Edition` sans accent (et inversement).
22. Sélectionner une ou plusieurs pièces jointes (ex. le document exporté, un document éditorial) dans le sélecteur de pièces jointes → cliquer **Créer**.
23. Vérifier dans l'explorateur de fichiers du coffre :
    - le brouillon de lettre a bien été créé dans `<Edition>/Soumissions/` ;
    - un sous-dossier `<titre du courrier> - Pièces jointes` existe à côté, contenant des COPIES des pièces jointes sélectionnées (pas des raccourcis) ;
    - les fichiers originaux sélectionnés sont toujours à leur emplacement d'origine, inchangés ;
    - **aucun second dossier `Édition` (ou `Edition`) concurrent** n'a été créé à la racine du projet — un seul dossier Édition existe, celui d'origine.
24. Dans le panneau Courrier, vérifier que la section Pièces jointes liste bien les copies (chemins pointant vers le sous-dossier de soumission).
25. Rédiger le corps de la lettre, puis cliquer **Imprimer / enregistrer en PDF** → vérifier que la boîte de dialogue d'impression système s'ouvre avec le contenu complet et lisible (pas de page blanche, pas de contenu tronqué) — c'est le point le plus sensible à un vrai rendu Chromium/Electron, à vérifier ici et non dans les tests Node.
26. Cliquer **Marquer comme envoyé** → vérifier dans l'explorateur de fichiers :
    - un sous-dossier `<Edition>/Versions envoyées/<titre du courrier>/` a été créé ;
    - il contient la lettre copiée (`<titre>.md`) ET un sous-dossier `Pièces jointes/` séparé, avec les copies des pièces jointes ;
    - le brouillon original reste dans `Soumissions`, inchangé (à part le statut passé à "Envoyé") ;
    - source (brouillon), pièces jointes copiées et export final sont donc bien dans des emplacements clairement distincts.
27. Répéter l'étape 21-23 une seconde fois avec le même titre de courrier → vérifier qu'aucun fichier ni dossier existant n'est écrasé (suffixe `-1` appliqué).
28. Revenir dans Feuillets → vérifier que le Kanban, le registre, les contacts et le reste de l'interface éditoriale n'ont subi aucune régression pendant tout ce parcours.
