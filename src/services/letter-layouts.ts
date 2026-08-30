import { resolveLetterLocale } from "./letter-locale.js";
import type {
  BlockLetterLayout,
  Din5008LetterLayout,
  LetterLayoutId,
  LetterLayoutProfile,
  LetterLocale,
  LetterPageSize,
  NoteLetterLayout,
  TemplateKey,
  TurkishOfficialLetterLayout,
  ZonedLetterLayout,
} from "../types.js";

const A4_PAGE: LetterPageSize = { name: "A4", widthMm: 210, heightMm: 297 };
const US_LETTER_PAGE: LetterPageSize = { name: "Letter", widthMm: 215.9, heightMm: 279.4 };
const USER_FONT = { mode: "user" } as const;
const TEMPLATE_BODY = {
  align: "template",
  firstLineIndentMm: "template",
  paragraphGapMm: "template",
  blankLineBetweenParagraphs: "template",
} as const;
const BLOCK_BODY = {
  align: "left",
  firstLineIndentMm: 0,
  paragraphGapMm: 4,
  blankLineBetweenParagraphs: true,
} as const;
const BLOCK_SEQUENCE = ["sender", "date", "recipient", "subject", "body", "signature"] as const;

export const FR_ZONED_LAYOUT: ZonedLetterLayout = {
  id: "fr-zoned",
  label: "Présentation française",
  basis: "legacy",
  basisLabel: "Présentation historique Courrier adaptée aux usages français",
  family: "zoned",
  page: A4_PAGE,
  margins: { mode: "legacy-uniform", fallbackMm: 25 },
  font: USER_FONT,
  body: TEMPLATE_BODY,
  sender: { widthMm: 80, align: "left" },
  recipient: { widthMm: 76, topGapMm: 30, align: "right", bold: true },
  date: { align: "right", topGapMm: 10 },
  signature: { align: "right", topGapMm: 10 },
};

export const UK_BLOCK_LAYOUT: BlockLetterLayout = {
  id: "uk-block",
  label: "Block britannique",
  basis: "convention",
  basisLabel: "Convention professionnelle britannique",
  family: "block",
  page: A4_PAGE,
  margins: { mode: "fixed", topMm: 25, rightMm: 25, bottomMm: 25, leftMm: 25 },
  font: USER_FONT,
  body: BLOCK_BODY,
  sequence: BLOCK_SEQUENCE,
  sectionGapMm: 6,
  dateAlign: "left",
  subjectAlign: "left",
  signatureAlign: "left",
};

export const US_FULL_BLOCK_LAYOUT: BlockLetterLayout = {
  id: "us-full-block",
  label: "US Full Block",
  basis: "convention",
  basisLabel: "Convention professionnelle américaine — full block",
  family: "block",
  page: US_LETTER_PAGE,
  margins: { mode: "fixed", topMm: 25.4, rightMm: 25.4, bottomMm: 25.4, leftMm: 25.4 },
  font: USER_FONT,
  body: BLOCK_BODY,
  sequence: BLOCK_SEQUENCE,
  sectionGapMm: 6,
  dateAlign: "left",
  subjectAlign: "left",
  signatureAlign: "left",
};

export const DIN5008_FORM_B_LAYOUT: Din5008LetterLayout = {
  id: "din5008-form-b",
  label: "DIN 5008 — Form B",
  basis: "standard",
  basisLabel: "DIN 5008:2020 — Geschäftsbrief Form B",
  family: "din5008",
  page: A4_PAGE,
  margins: { mode: "fixed", topMm: 20, rightMm: 20, bottomMm: 20, leftMm: 25 },
  font: USER_FONT,
  body: BLOCK_BODY,
  addressField: { leftMm: 25, topMm: 45, widthMm: 85, heightMm: 45, addressStartTopMm: 62.7 },
  informationBlock: { leftMm: 125, topMm: 50, widthMm: 75 },
  subjectGapMm: 8,
  signatureAlign: "left",
};

export const ES_CLASSIC_LAYOUT: BlockLetterLayout = {
  id: "es-classic",
  label: "Correspondance espagnole classique",
  basis: "convention",
  basisLabel: "Convention professionnelle espagnole",
  family: "block",
  page: A4_PAGE,
  margins: { mode: "fixed", topMm: 25, rightMm: 25, bottomMm: 25, leftMm: 25 },
  font: USER_FONT,
  body: BLOCK_BODY,
  sequence: ["sender", "recipient", "date", "subject", "body", "signature"],
  sectionGapMm: 6,
  dateAlign: "right",
  subjectAlign: "left",
  signatureAlign: "right",
};

export const TR_BLOCK_LAYOUT: BlockLetterLayout = {
  id: "tr-block",
  label: "Correspondance turque",
  basis: "convention",
  basisLabel: "Convention professionnelle turque",
  family: "block",
  page: A4_PAGE,
  margins: { mode: "fixed", topMm: 25, rightMm: 25, bottomMm: 25, leftMm: 25 },
  font: USER_FONT,
  body: BLOCK_BODY,
  sequence: BLOCK_SEQUENCE,
  sectionGapMm: 6,
  dateAlign: "right",
  subjectAlign: "left",
  signatureAlign: "right",
};

export const TR_OFFICIAL_LAYOUT: TurkishOfficialLetterLayout = {
  id: "tr-official",
  label: "Correspondance officielle turque",
  basis: "regulation",
  basisLabel: "Règlement turc n°2646 (2020) — correspondance officielle",
  family: "tr-official",
  page: A4_PAGE,
  margins: { mode: "fixed", topMm: 15, rightMm: 15, bottomMm: 15, leftMm: 15 },
  font: { mode: "fixed", family: "Times New Roman", sizePt: 12 },
  body: { align: "both", firstLineIndentMm: 12.5, paragraphGapMm: 0, blankLineBetweenParagraphs: false },
  headerAlign: "center",
  metadataLayout: "number-left-date-right",
  subjectAlign: "left",
  recipientAlign: "center",
  signatureAlign: "right",
  footerContactRule: true,
};

export const NOTE_LAYOUT: NoteLetterLayout = {
  id: "note",
  label: "Note de service",
  basis: "legacy",
  basisLabel: "Mise en page interne Courrier",
  family: "note",
  page: A4_PAGE,
  margins: { mode: "legacy-uniform", fallbackMm: 25 },
  font: USER_FONT,
  body: TEMPLATE_BODY,
  titleAlign: "center",
  metaAlign: "left",
};

export const LETTER_LAYOUTS: Readonly<Record<LetterLayoutId, LetterLayoutProfile>> = {
  "fr-zoned": FR_ZONED_LAYOUT,
  "uk-block": UK_BLOCK_LAYOUT,
  "us-full-block": US_FULL_BLOCK_LAYOUT,
  "din5008-form-b": DIN5008_FORM_B_LAYOUT,
  "es-classic": ES_CLASSIC_LAYOUT,
  "tr-official": TR_OFFICIAL_LAYOUT,
  "tr-block": TR_BLOCK_LAYOUT,
  note: NOTE_LAYOUT,
};

export function getLetterLayout(localeValue: unknown, templateKey: TemplateKey): LetterLayoutProfile {
  if (templateKey === "note") return NOTE_LAYOUT;
  const locale: LetterLocale = resolveLetterLocale(localeValue);
  if (locale === "en-GB") return UK_BLOCK_LAYOUT;
  if (locale === "en-US") return US_FULL_BLOCK_LAYOUT;
  if (locale === "de-DE") return DIN5008_FORM_B_LAYOUT;
  if (locale === "es-ES") return ES_CLASSIC_LAYOUT;
  if (locale === "tr-TR") return templateKey === "administratif" ? TR_OFFICIAL_LAYOUT : TR_BLOCK_LAYOUT;
  return FR_ZONED_LAYOUT;
}
