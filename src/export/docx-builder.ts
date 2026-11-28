import { MiniZip } from "../utils/minizip.js";
import { cleanLetterTypography } from "../utils/letter-typography.js";
import { mmToTwips, resolvePageGeometry, resolveZonedGeometry } from "./layout-geometry.js";
import { resolveEffectiveBodyLayout, resolveEffectiveLetterFont, splitFirstLineBlock } from "./layout-runtime.js";
import type { DocxBuildData, DocxImage } from "../types.js";
import { buildBodyParagraphBlocks, bulletLine, letterRuns, numberedLine, quoteLine } from "./letter-markdown.js";

export { buildBodyParagraphBlocks } from "./letter-markdown.js";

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
    locale, profile, placeDateLine,
    layout,
    style, bodyRaw, expediteur, destinataire, objet, ref, pj,
    suiviPar, sousCouvert, modeEnvoi, mentions, signature, titreNote, de, a,
    signatureImage, headerImage,
  } = data;

  const dateLieu = placeDateLine;
  const clean = (value: string): string => cleanLetterTypography(value, locale);
  const bodyLayout = resolveEffectiveBodyLayout(layout, style);
  const effectiveFont = resolveEffectiveLetterFont(layout, data.fontFamily, data.fontSize);
  const fontName = effectiveFont.family;
  const fontSize = effectiveFont.sizeHalfPoints;
  const marginDxa = data.marginDxa || "1417";
  const pageGeometry = resolvePageGeometry(layout, marginDxa);
  const pageSizeXml = `<w:pgSz w:w="${mmToTwips(pageGeometry.widthMm)}" w:h="${mmToTwips(pageGeometry.heightMm)}"/>`;
  const identity = data.identityHeader;
  const headerTopTwips = identity ? mmToTwips(4.5) : 708;
  const topMargin = identity ? Math.max(pageGeometry.topMm, 14) : pageGeometry.topMm;
  const pageMarginsXml = `<w:pgMar w:top="${mmToTwips(topMargin)}" w:right="${mmToTwips(pageGeometry.rightMm)}" w:bottom="${mmToTwips(pageGeometry.bottomMm)}" w:left="${mmToTwips(pageGeometry.leftMm)}" w:header="${headerTopTwips}" w:footer="708" w:gutter="0"/>`;

  const FONT_RUN = `<w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:cs="${fontName}"/>`;

  const linesToRuns = (text: string, baseBold = false, size: string | number = fontSize): string =>
    letterRuns(text, true).map(run => run.text.split("\n").map(line => line
      ? `<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${run.bold || baseBold ? "<w:b/>" : ""}${run.italic ? "<w:i/>" : ""}${run.strike ? "<w:strike/>" : ""}</w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`
      : "").join("<w:r><w:br/></w:r>")).join("");

  const jcVal = bodyLayout.align;
  const pPr = (spacingBefore = "0", extra = ""): string =>
    `<w:pPr><w:spacing w:line="${style.lineSpacing}" w:lineRule="auto" w:before="${spacingBefore}" w:after="${mmToTwips(bodyLayout.paragraphGapMm)}"/><w:jc w:val="${jcVal}"/>${extra}</w:pPr>`;
  const ALINEA = bodyLayout.firstLineIndentMm > 0 ? `<w:ind w:firstLine="${mmToTwips(bodyLayout.firstLineIndentMm)}"/>` : "";
  const emptyP = (spacingBefore = "0"): string =>
    `<w:p><w:pPr><w:spacing w:before="${spacingBefore}" w:after="0"/></w:pPr></w:p>`;
  const boldRunXml = (label: string, value: string): string =>
    !value
      ? ""
      : `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(label ? `${label} ` : "")}</w:t></w:r><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/>${label ? "" : "<w:b/>"}</w:rPr><w:t xml:space="preserve">${escapeXml(value)}</w:t></w:r></w:p>`;

  const pjImprimable = clean(String(pj).replace(/\[\[(.*?)\]\]/g, "$1").replace(/\|.*/g, ""));

  const paragraphBlocks = buildBodyParagraphBlocks(bodyRaw);
  const bodyXml = paragraphBlocks
    .map((block, idx) => {
      const headingMatch = /^(#{1,6})\s+(.*)/.exec(block);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const size = 32 - level * 2;
        return `<w:p><w:pPr><w:spacing w:before="240" w:after="120"/><w:jc w:val="left"/></w:pPr>${linesToRuns(clean(headingMatch[2]), true, size)}</w:p>`;
      }
      if (bulletLine.test(block.split("\n", 1)[0])) {
        const listItems = block.split("\n").filter((l) => l.trim().length > 0);
        return listItems
          .map((line) => {
            const match = bulletLine.exec(line);
            if (!match) return `<w:p>${pPr("0", ALINEA)}${linesToRuns(clean(line), false)}</w:p>`;
            const spaces = match[1].length;
            const ilvl = Math.min(Math.floor(spaces / 2), 8);
            return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="${mmToTwips(bodyLayout.paragraphGapMm)}" w:line="${style.lineSpacing}" w:lineRule="auto"/><w:jc w:val="${jcVal}"/></w:pPr>${linesToRuns(clean(match[2]), false)}</w:p>`;
          })
          .join("\n");
      } else if (numberedLine.test(block.split("\n", 1)[0])) {
        const listItems = block.split("\n").map(line => (numberedLine.exec(line)?.[1] ?? line).trim());
        return listItems
          .map(
            (item) =>
              `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:spacing w:after="${mmToTwips(bodyLayout.paragraphGapMm)}" w:line="${style.lineSpacing}" w:lineRule="auto"/><w:jc w:val="${jcVal}"/></w:pPr>${linesToRuns(clean(item), false)}</w:p>`
          )
          .join("\n");
      } else if (block.startsWith(">")) {
        return `<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="12" w:space="10" w:color="A0A0A0"/></w:pBdr><w:ind w:left="400"/><w:spacing w:before="120" w:after="120"/></w:pPr>${linesToRuns(clean(block.replace(quoteLine, "")), false)}</w:p>`;
      } else {
        const paragraph = `<w:p>${pPr("0", ALINEA)}${linesToRuns(clean(block), false)}</w:p>`;
        return idx === 0 ? paragraph : bodyLayout.blankLineBetweenParagraphs ? `${emptyP("0")}\n${paragraph}` : paragraph;
      }
    })
    .join("\n");

  const zonedLayout = layout.family === "zoned" ? layout : null;
  const zonedGeometry = zonedLayout ? resolveZonedGeometry(zonedLayout, pageGeometry) : null;
  const sigAlign = zonedLayout ? zonedLayout.signature.align : "right";
  const sigImageXml = buildImageXml(signatureImage, "rIdSigImage", sigAlign);
  const headerImageXml = buildImageXml(headerImage, "rIdHeaderImage", "center");
  // Repli d'extension fidèle à l'original : `generateImageXml` renvoyait
  // toujours `ext: 'png'` par défaut, MÊME quand `data` était `null` (pas
  // d'image). Conservé tel quel plus bas dans `contentTypesXml` (voir
  // commentaire à cet endroit).
  const sigExt = signatureImage?.ext ?? "png";
  const headerExt = headerImage?.ext ?? "png";

  const alignedParagraph = (text: string, align: "left" | "right" | "center", beforeMm = 0, bold = false): string =>
    `<w:p><w:pPr><w:spacing w:line="${style.lineSpacing}" w:lineRule="auto" w:before="${mmToTwips(beforeMm)}" w:after="${mmToTwips(bodyLayout.paragraphGapMm)}"/><w:jc w:val="${align}"/></w:pPr>${linesToRuns(text, bold)}</w:p>`;
  const labeledParagraph = (label: string, value: string, align: "left" | "right", bold = false): string =>
    value ? alignedParagraph(label ? `${label} ${value}` : value, align, 0, bold) : "";

  let docXml: string;
  if (style.isNote || layout.family === "note") {
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${headerImageXml}<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:b/><w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">${escapeXml(clean(titreNote))}</w:t></w:r></w:p>${boldRunXml(profile.noteLabels.from, de)}${boldRunXml(profile.noteLabels.to, a)}${boldRunXml(profile.noteLabels.date, dateLieu)}${boldRunXml(profile.noteLabels.subject, objet)}${emptyP("240")}${bodyXml}<w:sectPr>${pageSizeXml}${pageMarginsXml}</w:sectPr></w:body></w:document>`;
  } else if (layout.family === "block") {
    const subjectParts = [
      sousCouvert ? alignedParagraph(`${profile.underCoverPrefix}${sousCouvert}`, layout.subjectAlign) : "",
      modeEnvoi ? alignedParagraph(modeEnvoi, layout.subjectAlign, 0, true) : "",
      labeledParagraph(profile.defaultSubjectPrefix ?? "", objet, layout.subjectAlign, true),
      labeledParagraph(profile.referencePrefix, ref, layout.subjectAlign),
      labeledParagraph(profile.attachmentsPrefix, pjImprimable, layout.subjectAlign),
      suiviPar ? alignedParagraph(`${profile.handledByPrefix} ${suiviPar}`, layout.subjectAlign) : "",
    ].filter(Boolean).join("");
    const sections: Record<string, string> = {
      sender: expediteur ? alignedParagraph(expediteur, "left") : "",
      date: dateLieu ? alignedParagraph(dateLieu, layout.dateAlign) : "",
      recipient: destinataire ? alignedParagraph(destinataire, "left") : "",
      subject: subjectParts,
      body: bodyXml,
      signature: signature || sigImageXml ? `${alignedParagraph(signature, layout.signatureAlign)}${buildImageXml(signatureImage, "rIdSigImage", layout.signatureAlign)}` : "",
    };
    const orderedSections = layout.sequence.map((section) => sections[section]).filter((section) => Boolean(section));
    const withGaps = orderedSections.map((section, index) => index === 0 ? section : `${emptyP(mmToTwips(layout.sectionGapMm).toString())}${section}`).join("");
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${headerImageXml}${mentions ? `<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(mentions.toUpperCase())}</w:t></w:r></w:p>` : ""}${withGaps}<w:sectPr>${pageSizeXml}${pageMarginsXml}</w:sectPr></w:body></w:document>`;
  } else if (layout.family === "din5008") {
    const address = layout.addressField;
    const info = layout.informationBlock;
    const noBorders = `<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>`;
    const addressWidthMm = address.widthMm;
    const middleWidthMm = Math.max(0, info.leftMm - (address.leftMm + address.widthMm));
    const informationWidthMm = info.widthMm;
    const headerZoneMm = Math.max(0, address.topMm - pageGeometry.topMm);
    const addressOffset = Math.max(0, address.addressStartTopMm - address.topMm);
    const informationOffset = Math.max(0, info.topMm - address.topMm);
    const infoText = [ref ? `${profile.referencePrefix} ${ref}` : "", suiviPar ? `${profile.handledByPrefix} ${suiviPar}` : "", dateLieu, pjImprimable ? `${profile.attachmentsPrefix} ${pjImprimable}` : ""].filter(Boolean).join("\n");
    const cell = (widthMm: number, content: string): string => `<w:tc><w:tcPr><w:tcW w:w="${mmToTwips(widthMm)}" w:type="dxa"/></w:tcPr>${content}</w:tc>`;
    const row = (heightMm: number, content: string): string => `<w:tr><w:trPr><w:trHeight w:val="${mmToTwips(heightMm)}" w:hRule="atLeast"/></w:trPr>${content}</w:tr>`;
    const dinTable = `<w:tbl><w:tblPr><w:tblW w:w="${mmToTwips(pageGeometry.contentWidthMm)}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${noBorders}</w:tblPr><w:tblGrid><w:gridCol w:w="${mmToTwips(addressWidthMm)}"/><w:gridCol w:w="${mmToTwips(middleWidthMm)}"/><w:gridCol w:w="${mmToTwips(informationWidthMm)}"/></w:tblGrid>${row(headerZoneMm, cell(addressWidthMm, `${headerImageXml}${expediteur ? alignedParagraph(expediteur, "left") : ""}`) + cell(middleWidthMm, "<w:p/>") + cell(informationWidthMm, "<w:p/>"))}${row(address.heightMm, cell(addressWidthMm, `${emptyP(mmToTwips(addressOffset).toString())}${alignedParagraph(destinataire, "left", 0, false)}`) + cell(middleWidthMm, "<w:p/>") + cell(informationWidthMm, `${emptyP(mmToTwips(informationOffset).toString())}${alignedParagraph(infoText, "left")}`))}</w:tbl>`;
    const dinSubject = labeledParagraph("", objet, "left", true);
    const dinFlow = [
      sousCouvert ? alignedParagraph(`${profile.underCoverPrefix}${sousCouvert}`, "left") : "",
      modeEnvoi ? alignedParagraph(modeEnvoi, "left", 0, true) : "",
      dinSubject,
      bodyXml,
      signature ? alignedParagraph(signature, layout.signatureAlign) : "",
      sigImageXml,
    ].filter(Boolean).join(emptyP(mmToTwips(layout.subjectGapMm).toString()));
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${mentions ? `<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(mentions.toUpperCase())}</w:t></w:r></w:p>` : ""}${dinTable}${emptyP(mmToTwips(layout.subjectGapMm).toString())}${dinFlow}<w:sectPr>${pageSizeXml}${pageMarginsXml}</w:sectPr></w:body></w:document>`;
  } else if (layout.family === "tr-official") {
    const institution = splitFirstLineBlock(expediteur);
    const metadata = `<w:tbl><w:tblPr><w:tblW w:w="${mmToTwips(pageGeometry.contentWidthMm)}" w:type="dxa"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:tcW w:w="${mmToTwips(pageGeometry.contentWidthMm / 2)}" w:type="dxa"/></w:tcPr>${alignedParagraph(ref ? `${profile.referencePrefix} ${ref}` : "", "left")}</w:tc><w:tc><w:tcPr><w:tcW w:w="${mmToTwips(pageGeometry.contentWidthMm / 2)}" w:type="dxa"/></w:tcPr>${alignedParagraph(dateLieu, "right")}</w:tc></w:tr></w:tbl>`;
    const officialBody = [
      headerImageXml,
      institution.firstLine ? alignedParagraph(institution.firstLine, "center", 0, true) : "",
      mentions ? alignedParagraph(mentions.toUpperCase(), "right", 0, true) : "",
      metadata,
      objet ? labeledParagraph(profile.defaultSubjectPrefix ?? "", objet, "left", true) : "",
      destinataire ? alignedParagraph(destinataire, "center", 0, false) : "",
      bodyXml,
      signature ? alignedParagraph(signature, "right") : "",
      sigImageXml,
      institution.remainingLines ? `<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="1"/></w:pBdr></w:pPr></w:p>${alignedParagraph(institution.remainingLines, "left")}` : "",
    ].filter(Boolean).join("");
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${officialBody}<w:sectPr>${pageSizeXml}${pageMarginsXml}</w:sectPr></w:body></w:document>`;
  } else {
    const zonedAddresses = zonedGeometry && zonedLayout
      ? `<w:tbl><w:tblPr><w:tblW w:w="${mmToTwips(pageGeometry.contentWidthMm)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="${mmToTwips(zonedGeometry.senderWidthMm)}"/><w:gridCol w:w="${mmToTwips(zonedGeometry.middleWidthMm)}"/><w:gridCol w:w="${mmToTwips(zonedGeometry.recipientWidthMm)}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${mmToTwips(zonedGeometry.senderWidthMm)}" w:type="dxa"/></w:tcPr>${alignedParagraph(expediteur, zonedLayout.sender.align)}</w:tc><w:tc><w:tcPr><w:tcW w:w="${mmToTwips(zonedGeometry.middleWidthMm)}" w:type="dxa"/></w:tcPr><w:p/></w:tc><w:tc><w:tcPr><w:tcW w:w="${mmToTwips(zonedGeometry.recipientWidthMm)}" w:type="dxa"/></w:tcPr>${alignedParagraph(destinataire, zonedLayout.recipient.align, zonedLayout.recipient.topGapMm, zonedLayout.recipient.bold)}</w:tc></w:tr></w:tbl>`
      : `<w:p>${pPr()}${linesToRuns(expediteur, false)}</w:p><w:p>${pPr()}${linesToRuns(destinataire, true)}</w:p>`;
    const dateXml = zonedGeometry && zonedLayout
      ? alignedParagraph(dateLieu, zonedLayout.date.align, zonedLayout.date.topGapMm)
      : `<w:p>${pPr()}${linesToRuns(dateLieu, false)}</w:p>`;
    const signatureXml = zonedGeometry && zonedLayout
      ? alignedParagraph(signature, zonedLayout.signature.align, zonedLayout.signature.topGapMm)
      : `<w:p>${pPr()}${linesToRuns(signature, false)}</w:p>`;
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${headerImageXml}${mentions ? `<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(mentions.toUpperCase())}</w:t></w:r></w:p>` : ""}${zonedAddresses}${sousCouvert ? `<w:p>${pPr("120")}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">${escapeXml(profile.underCoverPrefix + sousCouvert)}</w:t></w:r></w:p>` : ""}${dateXml}${emptyP("480")}${modeEnvoi ? `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(modeEnvoi)}</w:t></w:r></w:p>` : ""}${objet && profile.defaultSubjectPrefix === null ? boldRunXml("", objet) : boldRunXml(profile.defaultSubjectPrefix ?? "", objet)}${boldRunXml(profile.referencePrefix, ref)}${boldRunXml(profile.attachmentsPrefix, pjImprimable)}${suiviPar ? `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">${escapeXml(`${profile.handledByPrefix} ${suiviPar}`)}</w:t></w:r></w:p>` : ""}${emptyP("360")}${bodyXml}${emptyP("480")}${signatureXml}${sigImageXml}<w:sectPr>${pageSizeXml}${pageMarginsXml}</w:sectPr></w:body></w:document>`;
  }

  const identityRef = identity ? '<w:headerReference w:type="default" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdPacketHeader"/>' : "";
  const identityType = identity ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : "";
  const identityRel = identity ? '<Relationship Id="rIdPacketHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' : "";
  docXml = docXml.replace("<w:sectPr>", `<w:sectPr>${identityRef}`);

  // Quirk de l'original conservé tel quel : la déduplication d'extension
  // compare `headerExt !== sigExt` où `sigExt` vaut toujours "png" par
  // défaut MÊME s'il n'y a AUCUNE image de signature — donc si seule une
  // image d'en-tête PNG est présente (pas de signature), sa déclaration
  // <Default Extension="png".../> est omise à tort (elle est traitée comme
  // un doublon d'une entrée "signature" qui n'existe pourtant pas). Voir
  // INVENTORY.md §8/§13 : reproduit intentionnellement, pas corrigé.
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${signatureImage ? `<Default Extension="${sigExt === "jpeg" ? "jpg" : "png"}" ContentType="image/${sigExt}"/>` : ""}${headerImage && headerExt !== sigExt ? `<Default Extension="${headerExt === "jpeg" ? "jpg" : "png"}" ContentType="image/${headerExt}"/>` : ""}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${identityType}</Types>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${signatureImage ? `<Relationship Id="rIdSigImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/signature.${sigExt === "jpeg" ? "jpg" : "png"}"/>` : ""}${headerImage ? `<Relationship Id="rIdHeaderImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/header.${headerExt === "jpeg" ? "jpg" : "png"}"/>` : ""}<Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${identityRel}</Relationships>`;
  const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/><w:lvlText w:val="o"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="2"><w:numFmt w:val="bullet"/><w:lvlText w:val="▪"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="2160" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="3"><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="2880" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num></w:numbering>`;

  const zip = new MiniZip();
  zip.addFile("[Content_Types].xml", contentTypesXml);
  zip.addFile("_rels/.rels", relsXml);
  zip.addFile("word/document.xml", docXml);
  zip.addFile("word/numbering.xml", numberingXml);
  zip.addFile("word/_rels/document.xml.rels", docRelsXml);
  if (identity) {
    zip.addFile("word/header1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:color w:val="555555"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">${escapeXml(identity)}</w:t></w:r></w:p></w:hdr>`);
  }
  if (signatureImage) zip.addFile(`word/media/signature.${sigExt === "jpeg" ? "jpg" : "png"}`, signatureImage.data);
  if (headerImage) zip.addFile(`word/media/header.${headerExt === "jpeg" ? "jpg" : "png"}`, headerImage.data);
  return zip.generate();
}
