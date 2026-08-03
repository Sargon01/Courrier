import { MiniZip } from "../utils/minizip.js";
import { cleanFrenchTypography } from "../utils/french-typography.js";
import type { DocxBuildData, DocxImage } from "../types.js";

/** Échappement XML des 5 caractères réservés — port fidèle de la fonction
 * `escapeXml` locale à `buildDocxBuffer` (reference/main.js ligne 1311).
 * Ordre de remplacement identique (l'esperluette en premier). Signature
 * `string | null | undefined` plutôt que `unknown` (comme l'original
 * JavaScript non typé) : tous les appels réels passent des chaînes. */
function escapeXml(str: string | null | undefined): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Découpe un texte en blocs de paragraphe sur les lignes vides — port
 * fidèle de `buildBodyParagraphBlocks` (reference/main.js lignes
 * 1302-1306). */
export function buildBodyParagraphBlocks(bodyRaw: string): string[] {
  return bodyRaw
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

/** XML d'une image déjà résolue (inline, taille fixe 1200000×600000 EMU
 * quelle que soit sa taille réelle — fidèle à l'original, voir
 * INVENTORY.md §11.5c) — port fidèle du corps de `generateImageXml`
 * (reference/main.js lignes 1391-1396), sans la partie lecture du fichier
 * (déplacée chez l'appelant, voir DocxBuildData dans types.ts). */
function buildImageXml(image: DocxImage | null, relationId: string, align: string): string {
  if (!image) return "";
  return `<w:p><w:pPr><w:jc w:val="${align}"/></w:pPr><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1200000" cy="600000"/><wp:docPr id="${relationId}" name="Image"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="Image"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relationId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1200000" cy="600000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

/** Génère l'archive DOCX complète (OOXML + ZIP non compressé) — port
 * fidèle de `buildDocxBuffer` (reference/main.js lignes 1308-1419).
 *
 * Écarts délibérés avec l'original, documentés en détail dans
 * RECONSTRUCTION_PLAN.md (Lot 4) :
 *  - fonction synchrone (l'original était `async` uniquement à cause de la
 *    lecture des images via `vault.readBinary`, désormais faite par
 *    l'appelant — voir `DocxBuildData.signatureImage`/`headerImage`) ;
 *  - `fm`/`template` ne sont plus des paramètres (voir la note dans
 *    `types.ts` sur `DocxBuildData`) ;
 *  - aucune API Obsidian, Electron ou Node ici : uniquement des chaînes,
 *    `Uint8Array`/`DataView`, et `MiniZip`.
 *
 * Tout le reste — structure de l'archive, contenu XML, règles de mise en
 * page par gabarit, conversion Markdown → OOXML du corps — est un port
 * ligne à ligne, **bug de dédoublonnage d'extension d'image inclus** (voir
 * commentaire sur `contentTypesXml` ci-dessous) : le rendu produit pour les
 * mêmes données doit être strictement identique à celui de
 * `reference/main.js`. */
export function buildDocxBuffer(data: DocxBuildData): ArrayBuffer {
  const {
    style, bodyRaw, expediteur, destinataire, lieu, dateStr, objet, ref, pj,
    suiviPar, sousCouvert, modeEnvoi, mentions, signature, titreNote, de, a,
    signatureImage, headerImage,
  } = data;

  const dateLieu = `Fait à ${lieu}, ${dateStr}`;

  const fontName = data.fontFamily || style.font || "Garamond";
  const fontSize = data.fontSize || "22";
  const marginDxa = data.marginDxa || "1417";

  const FONT_RUN = `<w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:cs="${fontName}"/>`;

  const linesToRuns = (text: string, baseBold = false): string => {
    if (!text) return "";
    const lines = text.split("\n");
    let xml = "";
    lines.forEach((line, i) => {
      const parts = line.split(/(\*\*\*.*?\*\*\*|\*\*.*?\*\*|\*.*?\*|~~.*?~~|\[.*?\]\(.*?\))/g);
      parts.forEach((part) => {
        if (!part) return;
        let bold = baseBold;
        let italic = false;
        let strike = false;
        let t = part;
        if (t.startsWith("***") && t.endsWith("***")) {
          bold = true; italic = true; t = t.slice(3, -3);
        } else if (t.startsWith("**") && t.endsWith("**")) {
          bold = true; t = t.slice(2, -2);
        } else if (t.startsWith("*") && t.endsWith("*")) {
          italic = true; t = t.slice(1, -1);
        } else if (t.startsWith("~~") && t.endsWith("~~")) {
          strike = true; t = t.slice(2, -2);
        } else {
          const linkMatch = /^\[(.*?)\]\((.*?)\)$/.exec(t);
          if (linkMatch) t = `${linkMatch[1]} (${linkMatch[2]})`;
        }
        xml += `<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/>${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}${strike ? "<w:strike/>" : ""}</w:rPr><w:t xml:space="preserve">${escapeXml(t)}</w:t></w:r>`;
      });
      if (i < lines.length - 1) xml += `<w:r><w:br/></w:r>`;
    });
    return xml;
  };

  const jcVal = style.align === "left" ? "left" : "both";
  const pPr = (spacingBefore = "0", extra = ""): string =>
    `<w:pPr><w:spacing w:line="${style.lineSpacing}" w:lineRule="auto" w:before="${spacingBefore}" w:after="${style.paraSpacingAfter}"/><w:jc w:val="${jcVal}"/>${extra}</w:pPr>`;
  const ALINEA = style.alinea ? '<w:ind w:firstLine="567"/>' : "";
  const emptyP = (spacingBefore = "0"): string =>
    `<w:p><w:pPr><w:spacing w:before="${spacingBefore}" w:after="0"/></w:pPr></w:p>`;
  const boldRunXml = (label: string, value: string): string =>
    !value
      ? ""
      : `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${label} : </w:t></w:r><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">${escapeXml(value)}</w:t></w:r></w:p>`;

  const pjImprimable = cleanFrenchTypography(String(pj).replace(/\[\[(.*?)\]\]/g, "$1").replace(/\|.*/g, ""));

  const paragraphBlocks = buildBodyParagraphBlocks(bodyRaw);
  const bodyXml = paragraphBlocks
    .map((block, idx) => {
      const headingMatch = /^(#{1,6})\s+(.*)/.exec(block);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const size = 32 - level * 2;
        return `<w:p><w:pPr><w:spacing w:before="240" w:after="120"/><w:jc w:val="left"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(headingMatch[2])}</w:t></w:r></w:p>`;
      }
      if (/^(\s*)-\s/.exec(block)) {
        const listItems = block.split("\n").filter((l) => l.trim().length > 0);
        return listItems
          .map((line) => {
            const match = /^(\s*)-\s(.*)/.exec(line);
            if (!match) return `<w:p>${pPr("0", ALINEA)}${linesToRuns(cleanFrenchTypography(line), false)}</w:p>`;
            const spaces = match[1].length;
            const ilvl = Math.min(Math.floor(spaces / 2), 8);
            return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="0" w:line="${style.lineSpacing}" w:lineRule="auto"/><w:jc w:val="${jcVal}"/></w:pPr>${linesToRuns(cleanFrenchTypography(match[2]), false)}</w:p>`;
          })
          .join("\n");
      } else if (/^\d+\.\s/.exec(block)) {
        const listItems = block.split("\n").map((l) => l.replace(/^\d+\.\s/, "").trim());
        return listItems
          .map(
            (item) =>
              `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:spacing w:after="0" w:line="${style.lineSpacing}" w:lineRule="auto"/><w:jc w:val="${jcVal}"/></w:pPr>${linesToRuns(cleanFrenchTypography(item), false)}</w:p>`
          )
          .join("\n");
      } else if (block.startsWith("> ")) {
        return `<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="12" w:space="10" w:color="A0A0A0"/></w:pBdr><w:ind w:left="400"/><w:spacing w:before="120" w:after="120"/></w:pPr>${linesToRuns(cleanFrenchTypography(block.replace(/^>\s?/gm, "")), false)}</w:p>`;
      } else {
        const paragraph = `<w:p>${pPr("0", ALINEA)}${linesToRuns(cleanFrenchTypography(block), false)}</w:p>`;
        return idx === 0 ? paragraph : style.bodyBlankLine ? `${emptyP("0")}\n${paragraph}` : paragraph;
      }
    })
    .join("\n");

  const sigImageXml = buildImageXml(signatureImage, "rIdSigImage", "right");
  const headerImageXml = buildImageXml(headerImage, "rIdHeaderImage", "center");
  // Repli d'extension fidèle à l'original : `generateImageXml` renvoyait
  // toujours `ext: 'png'` par défaut, MÊME quand `data` était `null` (pas
  // d'image). Conservé tel quel plus bas dans `contentTypesXml` (voir
  // commentaire à cet endroit).
  const sigExt = signatureImage?.ext ?? "png";
  const headerExt = headerImage?.ext ?? "png";

  let docXml: string;
  if (style.isNote) {
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${headerImageXml}<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:b/><w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">${escapeXml(titreNote)}</w:t></w:r></w:p>${boldRunXml("DE", de)}${boldRunXml("À", a)}${boldRunXml("DATE", dateLieu)}${boldRunXml("OBJET", objet)}${emptyP("240")}${bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${marginDxa}" w:right="${marginDxa}" w:bottom="${marginDxa}" w:left="${marginDxa}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  } else {
    const rightPPr = (spacingBefore: string): string =>
      `<w:pPr><w:spacing w:line="${style.lineSpacing}" w:lineRule="auto" w:before="${spacingBefore}" w:after="0"/><w:ind w:left="5386"/></w:pPr>`;
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${headerImageXml}${mentions ? `<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(mentions.toUpperCase())}</w:t></w:r></w:p>` : ""}<w:p>${pPr()}${linesToRuns(expediteur, false)}</w:p>${sousCouvert ? `<w:p>${pPr("120")}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">S/C de ${escapeXml(sousCouvert)}</w:t></w:r></w:p>` : ""}<w:p>${rightPPr("480")}${linesToRuns(destinataire, true)}</w:p><w:p>${rightPPr("240")}${linesToRuns(dateLieu, false)}</w:p>${emptyP("480")}${modeEnvoi ? `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(modeEnvoi)}</w:t></w:r></w:p>` : ""}${boldRunXml("Objet", objet)}${boldRunXml("Réf.", ref)}${boldRunXml("PJ", pjImprimable)}${suiviPar ? `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">Dossier suivi par : ${escapeXml(suiviPar)}</w:t></w:r></w:p>` : ""}${emptyP("360")}${bodyXml}${emptyP("480")}<w:p>${rightPPr("0")}${linesToRuns(signature, false)}</w:p>${sigImageXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${marginDxa}" w:right="${marginDxa}" w:bottom="${marginDxa}" w:left="${marginDxa}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  }

  // Quirk de l'original conservé tel quel : la déduplication d'extension
  // compare `headerExt !== sigExt` où `sigExt` vaut toujours "png" par
  // défaut MÊME s'il n'y a AUCUNE image de signature — donc si seule une
  // image d'en-tête PNG est présente (pas de signature), sa déclaration
  // <Default Extension="png".../> est omise à tort (elle est traitée comme
  // un doublon d'une entrée "signature" qui n'existe pourtant pas). Voir
  // INVENTORY.md §8/§13 : reproduit intentionnellement, pas corrigé.
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${signatureImage ? `<Default Extension="${sigExt === "jpeg" ? "jpg" : "png"}" ContentType="image/${sigExt}"/>` : ""}${headerImage && headerExt !== sigExt ? `<Default Extension="${headerExt === "jpeg" ? "jpg" : "png"}" ContentType="image/${headerExt}"/>` : ""}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${signatureImage ? `<Relationship Id="rIdSigImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/signature.${sigExt === "jpeg" ? "jpg" : "png"}"/>` : ""}${headerImage ? `<Relationship Id="rIdHeaderImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/header.${headerExt === "jpeg" ? "jpg" : "png"}"/>` : ""}<Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`;
  const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/><w:lvlText w:val="o"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="2"><w:numFmt w:val="bullet"/><w:lvlText w:val="▪"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="2160" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="3"><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="2880" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num></w:numbering>`;

  const zip = new MiniZip();
  zip.addFile("[Content_Types].xml", contentTypesXml);
  zip.addFile("_rels/.rels", relsXml);
  zip.addFile("word/document.xml", docXml);
  zip.addFile("word/numbering.xml", numberingXml);
  zip.addFile("word/_rels/document.xml.rels", docRelsXml);
  if (signatureImage) zip.addFile(`word/media/signature.${sigExt === "jpeg" ? "jpg" : "png"}`, signatureImage.data);
  if (headerImage) zip.addFile(`word/media/header.${headerExt === "jpeg" ? "jpg" : "png"}`, headerImage.data);
  return zip.generate();
}
