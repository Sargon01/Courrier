import { buildBodyParagraphBlocks } from "./docx-builder.js";
import { cleanLetterTypography } from "../utils/letter-typography.js";
import { resolvePageGeometry, resolveZonedGeometry } from "./layout-geometry.js";
import { resolveEffectiveBodyLayout, splitFirstLineBlock } from "./layout-runtime.js";
import type { DocxImage, LetterLayoutProfile, LetterLocale, LetterProfile, TemplateStyle } from "../types.js";

/** Échappement HTML des 5 caractères réservés. Écart assumé et volontaire
 * avec `exportCourrierPdf` (reference/main.js) : l'original insérait le
 * texte du courrier directement dans le HTML **sans jamais l'échapper**
 * (contrairement à l'export DOCX, qui utilise `escapeXml` — voir
 * `docx-builder.ts`). C'est un vrai risque d'injection HTML dans le
 * bundle d'origine (un `objet` ou un corps contenant `<script>` aurait été
 * inséré tel quel). Corrigé ici — voir RECONSTRUCTION_PLAN.md, Lot 6. */
function escapeHtml(str: string | null | undefined): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Convertit les marqueurs Markdown inline (gras/italique/barré) en HTML,
 * sur un texte **déjà échappé** — port du comportement de
 * `exportCourrierPdf`, réordonné pour échapper d'abord (voir
 * `escapeHtml` ci-dessus) : aucun des caractères Markdown (`*`, `~`)
 * n'est affecté par l'échappement HTML, donc appliquer les deux dans cet
 * ordre est sûr et donne le même résultat visuel que l'original pour un
 * texte sans caractère HTML spécial. */
function inlineMarkdownToHtml(escaped: string): string {
  return escaped
    .replace(/\*\*\*(.*?)\*\*\*/g, "<b><i>$1</i></b>")
    .replace(/\*\*(.*?)\*\*/g, "<b>$1</b>")
    .replace(/\*(.*?)\*/g, "<i>$1</i>")
    .replace(/~~(.*?)~~/g, "<strike>$1</strike>")
    .replace(/\n/g, "<br>");
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function imageTag(image: DocxImage | null, className: string): string {
  if (!image) return "";
  const base64 = uint8ToBase64(image.data);
  return `<img class="${className}" src="data:image/${image.ext};base64,${base64}" alt="">`;
}

/** Données consommées par `buildPrintHtml` — même origine que
 * `DocxBuildData` (Lot 4/5, `prepareExportData` + images pré-résolues),
 * délibérément dupliqué comme type plutôt que réutilisé tel quel : garder
 * ce module strictement indépendant de `docx-builder.ts`/`types.ts` au-delà
 * de `buildBodyParagraphBlocks` (déjà exporté, réutilisé sans modification)
 * et `DocxImage`/`TemplateStyle` (types déjà partagés). */
export interface PrintRenderData {
  locale: LetterLocale;
  profile: LetterProfile;
  placeDateLine: string;
  layout: LetterLayoutProfile;
  marginDxa: string;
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
}

/** Convertit un bloc de corps (issu de `buildBodyParagraphBlocks`, Lot 4,
 * non modifié) en HTML — mêmes 4 types de bloc que le DOCX (titre, liste à
 * puces, liste numérotée, citation, paragraphe), avec le même repli
 * "paragraphe simple" en dernier recours.
 *
 * Écart assumé avec `exportCourrierPdf` (voir en-tête de fichier) : les
 * listes restent à un seul niveau (pas d'indentation imbriquée) — fidèle
 * au comportement réel de l'original pour les listes (contrairement au
 * DOCX, qui gère `ilvl`), une simplification délibérée pour ce lot. */
function blockToHtml(block: string, alinea: boolean, justify: boolean): string {
  const headingMatch = /^(#{1,6})\s+(.*)/.exec(block);
  if (headingMatch) {
    const level = headingMatch[1].length;
    return `<h${level}>${escapeHtml(headingMatch[2])}</h${level}>`;
  }
  if (/^(\s*)-\s/.exec(block)) {
    const items = block
      .split("\n")
      .filter((l) => l.trim().length > 0)
      .map((l) => `<li>${inlineMarkdownToHtml(escapeHtml(l.replace(/^\s*-\s?/, "")))}</li>`)
      .join("");
    return `<ul>${items}</ul>`;
  }
  if (/^\d+\.\s/.exec(block)) {
    const items = block
      .split("\n")
      .map((l) => `<li>${inlineMarkdownToHtml(escapeHtml(l.replace(/^\d+\.\s/, "")))}</li>`)
      .join("");
    return `<ol>${items}</ol>`;
  }
  if (block.startsWith("> ")) {
    const quoted = block.replace(/^>\s?/gm, "");
    return `<blockquote>${inlineMarkdownToHtml(escapeHtml(quoted))}</blockquote>`;
  }
  const classNames = ["courrier-print-p", justify ? "courrier-print-justify" : "courrier-print-left", alinea ? "courrier-print-alinea" : ""]
    .filter(Boolean)
    .join(" ");
  return `<div class="${classNames}">${inlineMarkdownToHtml(escapeHtml(block))}</div>`;
}

/** Génère le fragment HTML imprimable d'un courrier — remplace
 * `exportCourrierPdf` (reference/main.js lignes 1440-1449), reconstruit à
 * partir des mêmes données que l'export DOCX (`prepareExportData`, Lot 5).
 *
 * Écart assumé avec l'original (voir RECONSTRUCTION_PLAN.md, Lot 6,
 * décision explicitement demandée) : applique désormais le gabarit actif
 * (`style.isNote`) comme le DOCX — l'original utilisait la même mise en
 * page générique expéditeur/destinataire pour TOUS les gabarits, y compris
 * "note de service", sans jamais afficher DE/À/DATE/OBJET. C'est une
 * amélioration délibérée, pas un oubli de fidélité : contrairement au
 * DOCX (port strict), l'export PDF est un remplacement entièrement
 * reconstruit (plus aucun code Electron), donc pas soumis à la même
 * exigence de fidélité bit-à-bit.
 *
 * Fonction pure : aucune API DOM, Obsidian ou Electron — seulement des
 * chaînes et `btoa` (API Web standard, pour encoder les images en
 * data URI). Testable entièrement sans navigateur ni coffre. */
export function buildPrintHtml(data: PrintRenderData): string {
  const {
    locale, profile, placeDateLine,
    layout, marginDxa,
    style, bodyRaw, expediteur, destinataire, objet, ref, pj,
    suiviPar, sousCouvert, modeEnvoi, mentions, signature, titreNote, de, a,
    signatureImage, headerImage,
  } = data;

  const headerImg = imageTag(headerImage, "courrier-print-header-image");
  const sigImg = imageTag(signatureImage, "courrier-print-signature-image");
  const pageGeometry = resolvePageGeometry(layout, marginDxa);
  const bodyLayout = resolveEffectiveBodyLayout(layout, style);
  const zonedGeometry = layout.family === "zoned" ? resolveZonedGeometry(layout, pageGeometry) : null;
  const sectionGapMm = layout.family === "block" ? layout.sectionGapMm : 0;
  const layoutVariables = layout.family === "din5008"
    ? ` --courrier-page-left: ${pageGeometry.leftMm}mm; --courrier-page-top: ${pageGeometry.topMm}mm; --courrier-din-address-left: ${layout.addressField.leftMm}mm; --courrier-din-address-top: ${layout.addressField.topMm}mm; --courrier-din-address-width: ${layout.addressField.widthMm}mm; --courrier-din-address-height: ${layout.addressField.heightMm}mm; --courrier-din-address-start: ${layout.addressField.addressStartTopMm - layout.addressField.topMm}mm; --courrier-din-info-left: ${layout.informationBlock.leftMm}mm; --courrier-din-info-top: ${layout.informationBlock.topMm}mm; --courrier-din-info-width: ${layout.informationBlock.widthMm}mm; --courrier-din-flow-top: ${Math.max(layout.addressField.topMm + layout.addressField.heightMm, layout.informationBlock.topMm) + layout.subjectGapMm}mm;`
    : "";
  const blockVariables = layout.family === "block"
    ? ` --courrier-block-date-align: ${layout.dateAlign}; --courrier-block-signature-align: ${layout.signatureAlign};`
    : "";
  const pageVariables = zonedGeometry && layout.family === "zoned"
    ? ` style="--courrier-sender-width: ${zonedGeometry.senderWidthMm}mm; --courrier-recipient-width: ${zonedGeometry.recipientWidthMm}mm; --courrier-recipient-top-gap: ${layout.recipient.topGapMm}mm; --courrier-date-top-gap: ${layout.date.topGapMm}mm; --courrier-signature-top-gap: ${layout.signature.topGapMm}mm; --courrier-sender-align: ${layout.sender.align}; --courrier-recipient-align: ${layout.recipient.align}; --courrier-date-align: ${layout.date.align}; --courrier-signature-align: ${layout.signature.align}; --courrier-body-indent: ${bodyLayout.firstLineIndentMm}mm; --courrier-body-gap: ${bodyLayout.paragraphGapMm}mm; --courrier-section-gap: 0mm;"`
    : ` style="--courrier-body-indent: ${bodyLayout.firstLineIndentMm}mm; --courrier-body-gap: ${bodyLayout.paragraphGapMm}mm; --courrier-section-gap: ${sectionGapMm}mm;${blockVariables}${layoutVariables}"`;

  const pjImprimable = String(pj).replace(/\[\[(.*?)(?:\|.*?)?\]\]/g, "$1").replace(/\|.*/g, "");
  const subjectHtml = objet
    ? profile.defaultSubjectPrefix
      ? `<strong>${escapeHtml(profile.defaultSubjectPrefix)} </strong>${escapeHtml(objet)}`
      : `<strong>${escapeHtml(objet)}</strong>`
    : "";

  const bodyHtml = buildBodyParagraphBlocks(bodyRaw)
    .map((block) => blockToHtml(cleanLetterTypography(block, locale), bodyLayout.firstLineIndentMm > 0, bodyLayout.align === "both"))
    .join("");

  if (style.isNote) {
    return (
      `<div class="courrier-print-page courrier-print-note"${pageVariables}>` +
      headerImg +
      `<h1 class="courrier-print-note-title">${escapeHtml(titreNote)}</h1>` +
      `<div class="courrier-print-meta">` +
      (de ? `<div><strong>${escapeHtml(profile.noteLabels.from)}</strong> ${escapeHtml(de)}</div>` : "") +
      (a ? `<div><strong>${escapeHtml(profile.noteLabels.to)}</strong> ${escapeHtml(a)}</div>` : "") +
      `<div><strong>${escapeHtml(profile.noteLabels.date)}</strong> ${escapeHtml(placeDateLine)}</div>` +
      (objet ? `<div><strong>${escapeHtml(profile.noteLabels.subject)}</strong> ${escapeHtml(objet)}</div>` : "") +
      `</div>` +
      `<div class="courrier-print-body">${bodyHtml}</div>` +
      `</div>`
    );
  }

  if (layout.family === "block") {
    const subject = [
      sousCouvert ? `<div>${escapeHtml(profile.underCoverPrefix)}${escapeHtml(sousCouvert)}</div>` : "",
      modeEnvoi ? `<div><strong>${escapeHtml(modeEnvoi)}</strong></div>` : "",
      objet ? `<div><strong>${escapeHtml(profile.defaultSubjectPrefix ? `${profile.defaultSubjectPrefix} ` : "")}</strong>${escapeHtml(objet)}</div>` : "",
      ref ? `<div>${escapeHtml(profile.referencePrefix)} ${escapeHtml(ref)}</div>` : "",
      pjImprimable ? `<div>${escapeHtml(profile.attachmentsPrefix)} ${escapeHtml(pjImprimable)}</div>` : "",
      suiviPar ? `<div>${escapeHtml(profile.handledByPrefix)} ${escapeHtml(suiviPar)}</div>` : "",
    ].filter(Boolean).join("");
    const sections: Record<string, string> = {
      sender: expediteur ? `<div>${inlineMarkdownToHtml(escapeHtml(expediteur))}</div>` : "",
      date: placeDateLine ? `<div class="courrier-print-block-date">${escapeHtml(placeDateLine)}</div>` : "",
      recipient: destinataire ? `<div>${inlineMarkdownToHtml(escapeHtml(destinataire))}</div>` : "",
      subject: subject ? `<div class="courrier-print-block-subject">${subject}</div>` : "",
      body: bodyHtml ? `<div class="courrier-print-body">${bodyHtml}</div>` : "",
      signature: signature || sigImg ? `<div class="courrier-print-block-signature">${inlineMarkdownToHtml(escapeHtml(signature))}${sigImg}</div>` : "",
    };
    const sequenceHtml = layout.sequence.map((section) => sections[section]).filter(Boolean).map((section, index) => index === 0 ? section : `<div class="courrier-print-section-gap"></div>${section}`).join("");
    return `<div class="courrier-print-page courrier-print-block"${pageVariables}>${headerImg}${mentions ? `<div class="courrier-print-mentions">${escapeHtml(mentions.toUpperCase())}</div>` : ""}${sequenceHtml}</div>`;
  }

  if (layout.family === "din5008") {
    const din = `<div class="courrier-print-din-address">${inlineMarkdownToHtml(escapeHtml(destinataire))}</div>` +
      `<div class="courrier-print-din-information">${ref ? `<div>${escapeHtml(profile.referencePrefix)} ${escapeHtml(ref)}</div>` : ""}${suiviPar ? `<div>${escapeHtml(profile.handledByPrefix)} ${escapeHtml(suiviPar)}</div>` : ""}<div>${escapeHtml(placeDateLine)}</div>${pjImprimable ? `<div>${escapeHtml(profile.attachmentsPrefix)} ${escapeHtml(pjImprimable)}</div>` : ""}</div>`;
    return `<div class="courrier-print-page courrier-print-din"${pageVariables}>${headerImg}${mentions ? `<div class="courrier-print-mentions">${escapeHtml(mentions.toUpperCase())}</div>` : ""}<div class="courrier-print-din-sender">${inlineMarkdownToHtml(escapeHtml(expediteur))}</div>${din}<div class="courrier-print-din-flow">${sousCouvert ? `<div>${escapeHtml(profile.underCoverPrefix)}${escapeHtml(sousCouvert)}</div>` : ""}${modeEnvoi ? `<div>${escapeHtml(modeEnvoi)}</div>` : ""}${objet ? `<div class="courrier-print-din-subject"><strong>${escapeHtml(objet)}</strong></div>` : ""}<div class="courrier-print-body">${bodyHtml}</div><div class="courrier-print-din-signature">${inlineMarkdownToHtml(escapeHtml(signature))}${sigImg}</div></div></div>`;
  }

  if (layout.family === "tr-official") {
    const institution = splitFirstLineBlock(expediteur);
    return `<div class="courrier-print-page courrier-print-tr-official"${pageVariables}>${headerImg}${institution.firstLine ? `<div class="courrier-print-tr-header">${escapeHtml(institution.firstLine)}</div>` : ""}${mentions ? `<div class="courrier-print-mentions">${escapeHtml(mentions.toUpperCase())}</div>` : ""}<div class="courrier-print-tr-metadata"><span>${ref ? `${escapeHtml(profile.referencePrefix)} ${escapeHtml(ref)}` : ""}</span><span>${escapeHtml(placeDateLine)}</span></div>${objet ? `<div class="courrier-print-tr-subject"><strong>${escapeHtml(profile.defaultSubjectPrefix ?? "")} ${escapeHtml(objet)}</strong></div>` : ""}${destinataire ? `<div class="courrier-print-tr-recipient">${inlineMarkdownToHtml(escapeHtml(destinataire))}</div>` : ""}<div class="courrier-print-body">${bodyHtml}</div><div class="courrier-print-tr-signature">${inlineMarkdownToHtml(escapeHtml(signature))}${sigImg}</div>${institution.remainingLines ? `<div class="courrier-print-tr-footer"><div>${escapeHtml(institution.remainingLines)}</div></div>` : ""}</div>`;
  }

  return (
    `<div class="courrier-print-page"${pageVariables}>` +
    headerImg +
    (mentions ? `<div class="courrier-print-mentions">${escapeHtml(mentions.toUpperCase())}</div>` : "") +
    (zonedGeometry
      ? `<div class="courrier-print-zoned-addresses"><div class="courrier-print-zoned-exp courrier-print-exp">${inlineMarkdownToHtml(escapeHtml(expediteur))}</div><div class="courrier-print-zoned-middle"></div><div class="courrier-print-zoned-dest courrier-print-dest">${inlineMarkdownToHtml(escapeHtml(destinataire))}</div></div>`
      : `<div class="courrier-print-exp">${inlineMarkdownToHtml(escapeHtml(expediteur))}</div><div class="courrier-print-dest">${inlineMarkdownToHtml(escapeHtml(destinataire))}</div><div class="courrier-print-clear"></div>`
    ) +
    (sousCouvert ? `<div class="courrier-print-souscouvert">${escapeHtml(profile.underCoverPrefix)}${escapeHtml(sousCouvert)}</div>` : "") +
    `<div class="courrier-print-date">${escapeHtml(placeDateLine)}</div>` +
    (modeEnvoi ? `<div class="courrier-print-modeenvoi">${escapeHtml(modeEnvoi)}</div>` : "") +
    `<div class="courrier-print-meta">` +
    (subjectHtml ? `<div>${subjectHtml}</div>` : "") +
    (ref ? `<div><strong>${escapeHtml(profile.referencePrefix)}</strong> ${escapeHtml(ref)}</div>` : "") +
    (pjImprimable ? `<div><strong>${escapeHtml(profile.attachmentsPrefix)}</strong> ${escapeHtml(pjImprimable)}</div>` : "") +
    (suiviPar ? `<div>${escapeHtml(profile.handledByPrefix)} ${escapeHtml(suiviPar)}</div>` : "") +
    `</div>` +
    `<div class="courrier-print-body">${bodyHtml}</div>` +
    `<div class="courrier-print-signature">${inlineMarkdownToHtml(escapeHtml(signature))}${sigImg}</div>` +
    `</div>`
  );
}
