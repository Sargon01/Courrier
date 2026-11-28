import type { TFile } from "obsidian";
import type { EditorialSubmission } from "./services/editorial-packet.js";
/** Clé de gabarit de courrier — port fidèle des clés de TEMPLATES
 * (reference/main.js lignes 13-30). */
export type TemplateKey = "administratif" | "commercial" | "particulier" | "note";

export type LetterLocale = "fr-FR" | "en-GB" | "en-US" | "de-DE" | "es-ES" | "tr-TR";

export interface LetterProfile {
  locale: LetterLocale;
  label: string;
  country: string;
  language: string;
  defaultSubjectPrefix: string | null;
  referencePrefix: string;
  attachmentsPrefix: string;
  handledByPrefix: string;
  underCoverPrefix: string;
  noteLabels: {
    from: string;
    to: string;
    date: string;
    subject: string;
  };
  salutations: readonly string[];
  closings: readonly string[];
}

export type LetterLayoutId =
  | "fr-zoned"
  | "uk-block"
  | "us-full-block"
  | "din5008-form-b"
  | "es-classic"
  | "tr-official"
  | "tr-block"
  | "note";

export type LetterLayoutBasis = "legacy" | "convention" | "standard" | "regulation";

export interface LetterPageSize {
  name: "A4" | "Letter";
  widthMm: number;
  heightMm: number;
}

export type LetterPageMargins =
  | { mode: "legacy-uniform"; fallbackMm: number }
  | { mode: "fixed"; topMm: number; rightMm: number; bottomMm: number; leftMm: number };

export type LetterFontPolicy =
  | { mode: "user" }
  | { mode: "fixed"; family: string; sizePt: number };

export interface LetterBodyLayout {
  align: "template" | "left" | "both";
  firstLineIndentMm: "template" | number;
  paragraphGapMm: "template" | number;
  blankLineBetweenParagraphs: "template" | boolean;
}

export interface LetterLayoutCommon {
  id: LetterLayoutId;
  label: string;
  basis: LetterLayoutBasis;
  basisLabel: string;
  page: LetterPageSize;
  margins: LetterPageMargins;
  font: LetterFontPolicy;
  body: LetterBodyLayout;
}

export interface ZonedLetterLayout extends LetterLayoutCommon {
  family: "zoned";
  sender: { widthMm: number; align: "left" | "right" };
  recipient: { widthMm: number; topGapMm: number; align: "left" | "right"; bold: boolean };
  date: { align: "left" | "right"; topGapMm: number };
  signature: { align: "left" | "right"; topGapMm: number };
}

export type LetterBlockSection = "sender" | "date" | "recipient" | "subject" | "body" | "signature";

export interface BlockLetterLayout extends LetterLayoutCommon {
  family: "block";
  sequence: readonly LetterBlockSection[];
  sectionGapMm: number;
  dateAlign: "left" | "right";
  subjectAlign: "left" | "right";
  signatureAlign: "left" | "right";
}

export interface Din5008LetterLayout extends LetterLayoutCommon {
  family: "din5008";
  addressField: { leftMm: number; topMm: number; widthMm: number; heightMm: number; addressStartTopMm: number };
  informationBlock: { leftMm: number; topMm: number; widthMm: number };
  subjectGapMm: number;
  signatureAlign: "left" | "right";
}

export interface TurkishOfficialLetterLayout extends LetterLayoutCommon {
  family: "tr-official";
  headerAlign: "center";
  metadataLayout: "number-left-date-right";
  subjectAlign: "left";
  recipientAlign: "center";
  signatureAlign: "right";
  footerContactRule: boolean;
}

export interface NoteLetterLayout extends LetterLayoutCommon {
  family: "note";
  titleAlign: "center";
  metaAlign: "left";
}

export type LetterLayoutProfile =
  | ZonedLetterLayout
  | BlockLetterLayout
  | Din5008LetterLayout
  | TurkishOfficialLetterLayout
  | NoteLetterLayout;

/** Union des clés de champ utilisées à travers les 4 gabarits — port
 * fidèle des clés de FIELD_META (reference/main.js lignes 32-49). */
export type FieldKey =
  | "en_tete_image"
  | "expediteur"
  | "destinataire"
  | "sous_couvert"
  | "mentions"
  | "lieu"
  | "date"
  | "objet"
  | "ref"
  | "pj"
  | "suivi_par"
  | "mode_envoi"
  | "signature"
  | "signature_image"
  | "titre_note"
  | "de"
  | "a";

/** Options de mise en page d'un gabarit — port fidèle de `style` dans
 * TEMPLATES. `isNote` bascule le rendu vers la mise en page "note de
 * service" (voir INVENTORY.md §8 pour le détail de la construction OOXML,
 * pas encore portée à ce lot). */
export interface TemplateStyle {
  alinea: boolean;
  align: "both" | "left";
  lineSpacing: number;
  paraSpacingAfter: number;
  bodyBlankLine: boolean;
  isNote?: boolean;
  /** Jamais défini par aucun des 4 gabarits (voir constants.ts) — présent
   * uniquement parce que `buildDocxBuffer` le lit dans une chaîne de repli
   * `settings.fontFamily || style.font || 'Garamond'` où `settings.fontFamily`
   * est toujours vrai par défaut, rendant ce repli mort en pratique (voir
   * INVENTORY.md §8). Conservé pour fidélité au code source d'origine. */
  font?: string;
}

/** Un gabarit de courrier — port fidèle d'une entrée de TEMPLATES. */
export interface LetterTemplate {
  label: string;
  icon: string;
  color: string;
  fields: FieldKey[];
  style: TemplateStyle;
}

/** Métadonnées d'affichage d'un champ — port fidèle d'une entrée de
 * FIELD_META. */
export interface FieldMeta {
  label: string;
  type: "text" | "textarea";
  placeholder: string;
  required?: boolean;
  rows?: number;
}

/** Sous-objet de suivi imbriqué dans la frontmatter d'un courrier — clés
 * connues documentées à titre indicatif (statut, date_relance,
 * email_destinataire, historique, *_linked_path — voir INVENTORY.md §2),
 * mais typé comme un sac ouvert : `getSuiviField`/`setSuiviField`
 * acceptent n'importe quelle clé, fidèle à l'original qui ne validait rien
 * ici. */
export type CourrierSuivi = Record<string, unknown>;

/** Frontmatter d'un courrier — sac de propriétés ouvert avec un sous-objet
 * `suivi` optionnel. Volontairement permissif (pas d'union stricte de
 * clés) : le plugin ne doit jamais supprimer une propriété YAML qu'il ne
 * connaît pas (voir Lot 2, RECONSTRUCTION_PLAN.md), donc son typage ne doit
 * pas non plus prétendre connaître la liste exhaustive des clés possibles. */
export type CourrierFrontmatter = Record<string, unknown> & { suivi?: CourrierSuivi };

/** Fiche contact — sac de propriétés ouvert (civilite, nom, titre_appel,
 * organisme, service, adresse, cp_ville, email, telephone, tags — voir
 * INVENTORY.md §2), plus `_filePath` : chemin du fichier source, ajouté à
 * la lecture par `getContactsFromFolder`, jamais persisté dans le YAML
 * (voir `updateContactFile`, qui l'exclut explicitement). */
export type Contact = Record<string, unknown> & { _filePath?: string };

/** Une entrée de la liste des modèles de texte (dossier `modelesFolder`,
 * scan récursif) — port fidèle du format renvoyé par `getTextTemplates`. */
export interface TextTemplateEntry {
  name: string;
  displayName: string;
  path: string;
}

/** Image déjà lue en mémoire, prête à être embarquée dans un DOCX —
 * `ext` est toujours `'png'` ou `'jpeg'` (jamais `'jpg'` : la conversion
 * d'extension de fichier vers nom de media `.jpg` se fait au moment de
 * l'assemblage de l'archive, voir `docx-builder.ts`, fidèle à l'original). */
export interface DocxImage {
  data: Uint8Array;
  ext: "png" | "jpeg";
}

/** Données déjà préparées consommées par `buildDocxBuffer` (Lot 4).
 *
 * Volontairement plus étroit que ce que `prepareExportData` (Lot 5, pas
 * encore porté) produira réellement : `fm` et `template` ne sont PAS repris
 * ici. Dans l'original, `fm` n'était utilisé QUE pour lire
 * `fm.signature_image` (remplacé ici par l'image déjà résolue
 * `signatureImage`) ; `template` était déstructuré mais jamais lu nulle
 * part dans `buildDocxBuffer` (variable morte dans le bundle d'origine).
 * Les images sont pré-résolues (lues via l'API Vault) par l'appelant —
 * c'est ce qui permet à ce moteur de rester testable sans aucune API
 * Obsidian (voir RECONSTRUCTION_PLAN.md, Lot 4). */
export interface DocxBuildData {
  identityHeader?: string;
  locale: LetterLocale;
  profile: LetterProfile;
  placeDateLine: string;
  layout: LetterLayoutProfile;
  style: TemplateStyle;
  bodyRaw: string;
  expediteur: string;
  destinataire: string;
  lieu: string;
  dateStr: string;
  objet: string;
  ref: string;
  pj: string;
  suiviPar: string;
  sousCouvert: string;
  modeEnvoi: string;
  mentions: string;
  signature: string;
  titreNote: string;
  de: string;
  a: string;
  signatureImage: DocxImage | null;
  headerImage: DocxImage | null;
  fontFamily: string;
  fontSize: string;
  marginDxa: string;
}

/** Saisie brute de la modale "Nouveau courrier" (Lot 8) — champs texte tels
 * que tapés, jamais encore nettoyés/validés (voir `createNewCourrier`,
 * `services/courrier-files.ts`, pour la logique de nettoyage/repli). */
export interface NewCourrierInput {
  sourceLetter?: TFile;
  templateKey: TemplateKey;
  locale?: LetterLocale;
  title: string;
  /** Bloc expéditeur (Lot 13) — préempli depuis l'identité par défaut des
   * réglages, librement modifiable. */
  expediteur: string;
  destinataire: string;
  objet: string;
  date: string;
  ref: string;
  folderPath: string;
  /** Chemin vault d'un modèle de texte (`getTextTemplates`, Lot 3) dont le
   * corps sert de contenu initial — chaîne vide si aucun modèle choisi. */
  templatePath: string;
  /** Corps déjà préparé par l'appelante (Lot 14B, `api.ts`) — prioritaire
   * sur `templatePath` s'il est fourni. `undefined` en usage normal
   * (modale de création manuelle), jamais une chaîne vide pour "aucun". */
  initialBody?: string;
  /** Nom du projet uniquement pour les soumissions Feuillets. Sa présence
   * active le paquet autonome `<Projet - Destinataire>/Dossier à envoyer`. */
  submissionProjectName?: string;
  /** Libellé de dossier résolu depuis le contact sélectionné, avec priorité
   * à l'organisation puis au nom complet. */
  submissionRecipientName?: string;
  /** Autorise explicitement une nouvelle occurrence si le dossier existe. */
  forceNewSubmission?: boolean;
  /** Origine du modèle affichée puis conservée dans la lettre. */
  modelOrigin?: string;
  /** Date ISO AAAA-MM-JJ facultative de prochaine relance. */
  dateRelance?: string;
  /** Export direct fourni par Feuillets, exécuté une fois le paquet créé. */
  exportManuscritDocx?: (destinationFolderPath: string, suggestedBaseName: string) => Promise<string | undefined>;
  /** Export d'un document éditorial Markdown individuel fourni par
   * Feuillets, une fois le dossier du paquet de soumission créé. */
  exportEditorialDocumentDocx?: (
    sourceFilePath: string,
    destinationFolderPath: string,
    suggestedBaseName: string
  ) => Promise<string | undefined>;
  /** Pièces jointes prévues (Lot 14C) — écrites dans `fm.pj` (liste, voir
   * `courrier-submission.ts`) si non vide. */
  pieceJointes?: string[];
  editorialSubmission?: EditorialSubmission;
}

/** Réglages persistés du plugin (voir INVENTORY.md §7).
 * `chrono` et `marginDxa` n'ont pas de contrôle dans l'onglet de réglages
 * (fidèle au comportement d'origine — voir INVENTORY.md §12/§13).
 *
 * Les 10 champs `expediteur*` sont **nouveaux par rapport à l'original**
 * (voir AUDIT-FIDELITE.md §7 et §Corrections) : l'ancien plugin n'avait
 * aucune identité d'expéditeur par défaut, seulement un champ par
 * courrier — ce qui, combiné à l'absence d'onglet de réglages dans la
 * reconstruction avant ce lot, ne laissait littéralement aucun moyen de
 * saisir un expéditeur nulle part. Un défaut réutilisable à chaque
 * courrier (surchargeable par courrier via `fm.expediteur`, exactement
 * comme l'original) résout le blocage réel constaté sans rien retirer du
 * comportement d'origine. */
export interface CourrierSettings {
  contactsFolder: string;
  modelesFolder: string;
  archiveFolder: string;
  /** Compteur de référence chrono par année civile, ex. { "2026": 3 }. */
  chrono: Record<string, number>;
  fontFamily: string;
  fontSize: string;
  marginDxa: string;
  expediteurNom: string;
  expediteurOrganisation: string;
  expediteurAdresse: string;
  expediteurComplement: string;
  expediteurCodePostal: string;
  expediteurVille: string;
  expediteurPays: string;
  expediteurLieuSignature: string;
  expediteurEnTeteImage: string;
  expediteurSignatureImage: string;
}

export const DEFAULT_SETTINGS: CourrierSettings = {
  contactsFolder: "Ressources/Contacts",
  modelesFolder: "Ressources/Modeles",
  archiveFolder: "Archives",
  chrono: {},
  fontFamily: "Garamond",
  fontSize: "22",
  marginDxa: "1417",
  expediteurNom: "",
  expediteurOrganisation: "",
  expediteurAdresse: "",
  expediteurComplement: "",
  expediteurCodePostal: "",
  expediteurVille: "",
  expediteurPays: "",
  expediteurLieuSignature: "",
  expediteurEnTeteImage: "",
  expediteurSignatureImage: "",
};
