import type { FieldKey, FieldMeta, LetterTemplate, TemplateKey } from "./types.js";

/** Les 4 gabarits de courrier — port fidèle de TEMPLATES
 * (reference/main.js lignes 13-30). Valeurs, ordre des champs et couleurs
 * inchangés (voir INVENTORY.md §3). */
export const TEMPLATES: Record<TemplateKey, LetterTemplate> = {
  administratif: {
    label: "Administratif officiel",
    icon: "landmark",
    color: "#4a7fd6",
    fields: ["en_tete_image", "expediteur", "destinataire", "sous_couvert", "mentions", "lieu", "date", "objet", "ref", "pj", "suivi_par", "signature", "signature_image"],
    style: { alinea: true, align: "both", lineSpacing: 276, paraSpacingAfter: 0, bodyBlankLine: true },
  },
  commercial: {
    label: "Commercial / Entreprise",
    icon: "briefcase",
    color: "#3ca66b",
    fields: ["en_tete_image", "expediteur", "destinataire", "lieu", "date", "objet", "ref", "signature", "signature_image"],
    style: { alinea: false, align: "both", lineSpacing: 276, paraSpacingAfter: 160, bodyBlankLine: false },
  },
  particulier: {
    label: "Particulier / LRAR",
    icon: "user",
    color: "#d68a3c",
    fields: ["expediteur", "destinataire", "mentions", "lieu", "date", "mode_envoi", "objet", "ref", "signature"],
    style: { alinea: true, align: "both", lineSpacing: 276, paraSpacingAfter: 0, bodyBlankLine: true },
  },
  note: {
    label: "Note de service",
    icon: "clipboard-list",
    color: "#9c5cd6",
    fields: ["en_tete_image", "titre_note", "de", "a", "date", "objet"],
    style: { alinea: false, align: "left", lineSpacing: 276, paraSpacingAfter: 120, bodyBlankLine: false, isNote: true },
  },
};

/** Un fichier n'est reconnu comme courrier que si `modele` est l'une des 4
 * clés ci-dessus (Lot 13, écart délibéré avec l'original et avec les Lots
 * 0-12 : voir AUDIT-FIDELITE.md §5) — pas simplement une chaîne non vide.
 * L'ancien plugin (et la reconstruction jusqu'ici) acceptait n'importe
 * quelle valeur de `modele`, ce qui pouvait faire passer une note
 * ordinaire pour un courrier dès qu'elle portait par coïncidence une
 * propriété `modele`. Aucun courrier réel (ancien ou nouveau) n'a jamais
 * eu de `modele` en dehors de ces 4 valeurs : cette restriction ne perd
 * donc aucun courrier légitime. */
export function isKnownTemplateKey(value: unknown): value is TemplateKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TEMPLATES, value);
}

/** Métadonnées d'affichage par champ — port fidèle de FIELD_META
 * (reference/main.js lignes 32-49). */
export const FIELD_META: Record<FieldKey, FieldMeta> = {
  en_tete_image: { label: "Logo / En-tête (chemin)", type: "text", placeholder: "Ressources/logo.png" },
  expediteur: { label: "Expéditeur", type: "textarea", placeholder: "Nom\nAdresse\nVille…" },
  destinataire: { label: "Destinataire", type: "textarea", placeholder: "Nom\nOrganisme\nAdresse…" },
  sous_couvert: { label: "Sous couvert de (S/C)", type: "text", placeholder: "Monsieur le Maire" },
  mentions: { label: "Mentions spéciales", type: "text", placeholder: "LRAR, Confidentiel…" },
  lieu: { label: "Lieu", type: "text", placeholder: "Hôtel de Ville" },
  date: { label: "Date", type: "text", placeholder: "20 juillet 2026" },
  objet: { label: "Objet", type: "text", placeholder: "Objet du courrier", required: true },
  ref: { label: "Référence (chrono)", type: "text", placeholder: "Générée automatiquement" },
  pj: { label: "Pièces jointes (ex: [[doc.pdf]])", type: "text", placeholder: "[[document.pdf]]" },
  suivi_par: { label: "Dossier suivi par", type: "text", placeholder: "Jean Dupont" },
  mode_envoi: { label: "Mode d'envoi", type: "text", placeholder: "LRAR / Mail / Main propre" },
  signature: { label: "Signature", type: "textarea", placeholder: "Prénom Nom\nAdjoint au Maire", rows: 2 },
  signature_image: { label: "Image signature (chemin)", type: "text", placeholder: "Ressources/signature.png" },
  titre_note: { label: "Titre de la note", type: "text", placeholder: "NOTE DE SERVICE" },
  de: { label: "De", type: "text", placeholder: "L'Adjoint au Maire" },
  a: { label: "À", type: "text", placeholder: "Ensemble des chefs de service", required: true },
};

/** Formules d'appel (insérées en début de courrier) — port fidèle de
 * FORMULES_APPEL (reference/main.js lignes 51-60). */
export const FORMULES_APPEL: readonly string[] = [
  "Madame, Monsieur,",
  "Monsieur le Maire,",
  "Madame la Maire,",
  "Monsieur le Préfet,",
  "Madame la Directrice,",
  "Monsieur le Directeur,",
  "Cher collègue,",
  "Chèr(e) ami(e),",
];

/** Formules de politesse (insérées en fin de courrier) — port fidèle de
 * FORMULES_POLITESSE (reference/main.js lignes 62-69). */
export const FORMULES_POLITESSE: readonly string[] = [
  "Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.",
  "Je vous prie de bien vouloir agréer, Monsieur le Maire, l’expression de ma considération distinguée.",
  "Dans cette attente, je vous prie d'agréer, Madame, l'expression de mes salutations les meilleures.",
  "Veuillez agréer, Monsieur le Directeur, l’expression de ma respectueuse considération.",
  "Je vous saurais gré de bien vouloir donner une suite favorable à cette demande, et vous prie d'agréer l'expression de mes salutations distinguées.",
];

/** Enum du statut de suivi — écart assumé avec l'original (reference/main.js
 * ligne 71, qui listait `['Brouillon', 'Envoyé', 'En attente de réponse',
 * 'Traité', 'Classé', 'Archivé']`) : liste explicitement redéfinie pour le
 * Lot 10 (RECONSTRUCTION_PLAN.md), sur demande directe de l'utilisateur.
 * Toute valeur déjà présente dans un courrier existant (y compris
 * l'ancienne, ex. "Traité") reste lue et affichée sans erreur — rien dans
 * la lecture (`getSuiviField`) ni l'affichage (registre, résumé du
 * panneau) ne valide contre cette liste ; elle ne pilote que les options
 * proposées par les sélecteurs de changement de statut. L'ordre est
 * signifiant : c'est l'ordre d'affichage dans les listes déroulantes. */
export const STATUTS: readonly string[] = ["Brouillon", "À envoyer", "Envoyé", "En attente", "Répondu", "Classé"];

/** Un champ de la fiche contact — clé YAML, libellé affiché, et si le
 * champ compte pour l'indicateur "contact incomplet" (Lot 12). */
export interface ContactFieldMeta {
  key: string;
  label: string;
  required?: boolean;
}

/** Champs d'un contact — écart assumé et **explicitement demandé** avec
 * l'original (reference/main.js, `ContactModal` : `civilite`, `nom`,
 * `titre_appel`, `organisme`, `service`, `adresse`, `cp_ville` combiné,
 * `email`, `telephone`, `tags` — voir INVENTORY.md §54/§134). Liste
 * redéfinie pour ce lot, même principe que `STATUTS` (Lot 10) : `nom` +
 * `prenom` (nouveau, séparé) remplacent `civilite`+`nom` ; `organisation`
 * remplace `organisme` ; `fonction` remplace `service` ; `code_postal` et
 * `ville` (nouveaux, séparés) remplacent `cp_ville` combiné ;
 * `complement_adresse` et `pays` sont nouveaux ; `courriel` remplace
 * `email` ; `formule_appel` remplace `titre_appel` ; `notes` remplace
 * `tags`. Source unique de vérité pour le formulaire (`contact-modal.ts`)
 * ET pour l'indicateur "contact incomplet" (`courrier-contacts-view.ts`,
 * `required: true` ci-dessous) — pas de liste de champs dupliquée entre
 * les deux. Seuls `nom`, `adresse`, `code_postal`, `ville` sont requis, en
 * cohérence avec la liste fournie pour ce lot (les autres champs y sont
 * explicitement qualifiés de "facultatif(s)"). */
export const CONTACT_FIELDS: readonly ContactFieldMeta[] = [
  { key: "nom", label: "Nom", required: true },
  { key: "prenom", label: "Prénom" },
  { key: "organisation", label: "Organisation" },
  { key: "fonction", label: "Fonction" },
  { key: "adresse", label: "Adresse", required: true },
  { key: "complement_adresse", label: "Complément d'adresse" },
  { key: "code_postal", label: "Code postal", required: true },
  { key: "ville", label: "Ville", required: true },
  { key: "region", label: "Région / État / Province / İl" },
  { key: "pays", label: "Pays" },
  { key: "courriel", label: "Courriel" },
  { key: "telephone", label: "Téléphone" },
  { key: "formule_appel", label: "Formule d'appel" },
  { key: "notes", label: "Notes" },
];
