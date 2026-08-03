import { buildBodyParagraphBlocks } from "./docx-builder.js";
import type { DocxImage, TemplateStyle } from "../types.js";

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
    style, bodyRaw, expediteur, destinataire, lieu, dateStr, objet, ref, pj,
    suiviPar, sousCouvert, modeEnvoi, mentions, signature, titreNote, de, a,
    signatureImage, headerImage,
  } = data;

  const justify = style.align !== "left";
  const headerImg = imageTag(headerImage, "courrier-print-header-image");
  const sigImg = imageTag(signatureImage, "courrier-print-signature-image");

  const pjImprimable = String(pj).replace(/\[\[(.*?)(?:\|.*?)?\]\]/g, "$1").replace(/\|.*/g, "");

  const bodyHtml = buildBodyParagraphBlocks(bodyRaw)
    .map((block) => blockToHtml(block, style.alinea, justify))
    .join("");

  const rootStyle = `--courrier-print-font-family: ${escapeHtml(data.fontFamily || "Garamond")}; --courrier-print-font-size: ${parseInt(data.fontSize, 10) / 2 || 11}pt;`;

  if (style.isNote) {
    return (
      `<div class="courrier-print-page courrier-print-note" style="${rootStyle}">` +
      headerImg +
      `<h1 class="courrier-print-note-title">${escapeHtml(titreNote)}</h1>` +
      `<div class="courrier-print-meta">` +
      (de ? `<div><strong>DE :</strong> ${escapeHtml(de)}</div>` : "") +
      (a ? `<div><strong>À :</strong> ${escapeHtml(a)}</div>` : "") +
      `<div><strong>DATE :</strong> Fait à ${escapeHtml(lieu)}, ${escapeHtml(dateStr)}</div>` +
      (objet ? `<div><strong>OBJET :</strong> ${escapeHtml(objet)}</div>` : "") +
      `</div>` +
      `<div class="courrier-print-body">${bodyHtml}</div>` +
      `</div>`
    );
  }

  return (
    `<div class="courrier-print-page" style="${rootStyle}">` +
    headerImg +
    (mentions ? `<div class="courrier-print-mentions">${escapeHtml(mentions.toUpperCase())}</div>` : "") +
    `<div class="courrier-print-exp">${inlineMarkdownToHtml(escapeHtml(expediteur))}</div>` +
    `<div class="courrier-print-dest">${inlineMarkdownToHtml(escapeHtml(destinataire))}</div>` +
    `<div class="courrier-print-clear"></div>` +
    (sousCouvert ? `<div class="courrier-print-souscouvert">S/C de ${escapeHtml(sousCouvert)}</div>` : "") +
    `<div class="courrier-print-date">Fait à ${escapeHtml(lieu)}, ${escapeHtml(dateStr)}</div>` +
    (modeEnvoi ? `<div class="courrier-print-modeenvoi">${escapeHtml(modeEnvoi)}</div>` : "") +
    `<div class="courrier-print-meta">` +
    (objet ? `<div><strong>Objet :</strong> ${escapeHtml(objet)}</div>` : "") +
    (ref ? `<div><strong>Réf. :</strong> ${escapeHtml(ref)}</div>` : "") +
    (pjImprimable ? `<div><strong>PJ :</strong> ${escapeHtml(pjImprimable)}</div>` : "") +
    (suiviPar ? `<div>Dossier suivi par : ${escapeHtml(suiviPar)}</div>` : "") +
    `</div>` +
    `<div class="courrier-print-body">${bodyHtml}</div>` +
    `<div class="courrier-print-signature">${inlineMarkdownToHtml(escapeHtml(signature))}${sigImg}</div>` +
    `</div>`
  );
}
