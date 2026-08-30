import { resolvePageGeometry } from "./layout-geometry.js";
import { FR_ZONED_LAYOUT } from "../services/letter-layouts.js";
import type { LetterLayoutProfile, LetterLocale } from "../types.js";

/** Feuille de style autonome du document imprimé.
 * Ce CSS est embarqué uniquement dans le document isolé de l'iframe et ne
 * s'applique jamais au DOM d'Obsidian. */
export const PRINT_DOCUMENT_CSS = `
html,
body {
  margin: 0;
  padding: 0;
  background: #fff;
  color: #000;
}

.courrier-print-page {
  font-family: var(--courrier-print-font-family, Garamond), serif;
  font-size: var(--courrier-print-font-size, 11pt);
  line-height: 1.3;
  color: #000;
  background: #fff;
}

.courrier-print-header-image {
  display: block;
  max-width: 6cm;
  max-height: 3cm;
  margin: 0 auto 0.5cm auto;
}

.courrier-print-mentions {
  text-align: right;
  font-weight: bold;
  margin-bottom: 0.3cm;
}

.courrier-print-exp {
  min-width: 0;
}

.courrier-print-dest {
  font-weight: bold;
}

.courrier-print-clear {
  display: none;
}

.courrier-print-zoned-addresses {
  display: grid;
  grid-template-columns: var(--courrier-sender-width) 1fr var(--courrier-recipient-width);
}

.courrier-print-zoned-exp {
  text-align: var(--courrier-sender-align);
}

.courrier-print-zoned-dest {
  padding-top: var(--courrier-recipient-top-gap);
  text-align: var(--courrier-recipient-align);
}

.courrier-print-souscouvert {
  margin-top: 0.3cm;
}

.courrier-print-date {
  text-align: var(--courrier-date-align, right);
  margin-top: var(--courrier-date-top-gap, 1cm);
  margin-bottom: 0.5cm;
}

.courrier-print-modeenvoi {
  font-weight: bold;
  margin-bottom: 0.3cm;
}

.courrier-print-meta {
  margin-bottom: 1cm;
}

.courrier-print-body {
  margin-bottom: 1cm;
}

.courrier-print-p {
  margin-bottom: var(--courrier-body-gap, 0.5cm);
  text-indent: var(--courrier-body-indent, 1cm);
}

.courrier-print-justify {
  text-align: justify;
}

.courrier-print-left {
  text-align: left;
}

.courrier-print-alinea {
  text-indent: var(--courrier-body-indent);
}

.courrier-print-body ul,
.courrier-print-body ol {
  margin: 0 0 0.5cm 0;
  padding-left: 1cm;
}

.courrier-print-body blockquote {
  border-left: 3px solid #ccc;
  margin: 0 0 0.5cm 0;
  padding-left: 1cm;
  font-style: italic;
}

.courrier-print-body h1,
.courrier-print-body h2,
.courrier-print-body h3,
.courrier-print-body h4,
.courrier-print-body h5,
.courrier-print-body h6 {
  margin-top: 0.5cm;
  margin-bottom: 0.2cm;
}

.courrier-print-signature {
  text-align: var(--courrier-signature-align, right);
  margin-top: var(--courrier-signature-top-gap, 1cm);
}

.courrier-print-signature-image {
  display: block;
  max-width: 5cm;
  max-height: 3cm;
  margin-left: auto;
}

.courrier-print-note-title {
  text-align: center;
  margin-bottom: 0.6cm;
}

.courrier-print-section-gap {
  height: var(--courrier-section-gap, 0);
}

.courrier-print-block-subject {
  text-align: left;
}

.courrier-print-block-date {
  text-align: var(--courrier-block-date-align);
}

.courrier-print-block-signature {
  text-align: var(--courrier-block-signature-align);
}

.courrier-print-din {
  position: relative;
}

.courrier-print-din-address {
  position: absolute;
  left: calc(var(--courrier-din-address-left) - var(--courrier-page-left));
  top: calc(var(--courrier-din-address-top) - var(--courrier-page-top));
  width: var(--courrier-din-address-width);
  height: var(--courrier-din-address-height);
  padding-top: var(--courrier-din-address-start);
}

.courrier-print-din-information {
  position: absolute;
  left: calc(var(--courrier-din-info-left) - var(--courrier-page-left));
  top: calc(var(--courrier-din-info-top) - var(--courrier-page-top));
  width: var(--courrier-din-info-width);
}

.courrier-print-din-sender,
.courrier-print-din-subject,
.courrier-print-din-signature {
  text-align: left;
}

.courrier-print-tr-metadata {
  display: grid;
  grid-template-columns: 1fr 1fr;
}

.courrier-print-tr-metadata span:last-child {
  text-align: right;
}

.courrier-print-tr-header,
.courrier-print-tr-recipient {
  text-align: center;
}

.courrier-print-tr-subject {
  text-align: left;
}

.courrier-print-tr-signature {
  text-align: right;
}

.courrier-print-din-flow {
  margin-top: calc(var(--courrier-din-flow-top) - var(--courrier-page-top));
}

.courrier-print-tr-footer {
  border-top: 0.2mm solid #000;
  font-size: 9pt;
}
`;

export function buildStandalonePrintDocument(
  fragmentHtml: string,
  layout: LetterLayoutProfile = FR_ZONED_LAYOUT,
  marginDxa = "1417",
  locale: LetterLocale = "fr-FR"
): string {
  const geometry = resolvePageGeometry(layout, marginDxa);
  const pageRule = `@page { size: ${geometry.widthMm}mm ${geometry.heightMm}mm; margin: ${geometry.topMm}mm ${geometry.rightMm}mm ${geometry.bottomMm}mm ${geometry.leftMm}mm; }`;
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Courrier</title>
<style>${pageRule}
${PRINT_DOCUMENT_CSS}</style>
</head>
<body>
${fragmentHtml}
</body>
</html>`;
}
