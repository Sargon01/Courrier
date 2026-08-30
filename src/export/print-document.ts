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

@page {
  size: A4;
  margin: 2cm;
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
  width: 50%;
  float: left;
}

.courrier-print-dest {
  width: 45%;
  float: right;
  padding-top: 3cm;
  font-weight: bold;
  text-align: right;
}

.courrier-print-clear {
  clear: both;
}

.courrier-print-souscouvert {
  margin-top: 0.3cm;
}

.courrier-print-date {
  text-align: right;
  margin-top: 1cm;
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
  margin-bottom: 0.5cm;
}

.courrier-print-justify {
  text-align: justify;
}

.courrier-print-left {
  text-align: left;
}

.courrier-print-alinea {
  text-indent: 1cm;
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
  text-align: right;
  margin-top: 1cm;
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
`;

export function buildStandalonePrintDocument(fragmentHtml: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Courrier</title>
<style>${PRINT_DOCUMENT_CSS}</style>
</head>
<body>
${fragmentHtml}
</body>
</html>`;
}
