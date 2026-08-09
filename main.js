"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => CourrierPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian21 = require("obsidian");

// src/types.ts
var DEFAULT_SETTINGS = {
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
  expediteurSignatureImage: ""
};

// src/export/docx-export.ts
var import_obsidian4 = require("obsidian");

// src/constants.ts
var TEMPLATES = {
  administratif: {
    label: "Administratif officiel",
    icon: "landmark",
    color: "#4a7fd6",
    fields: ["en_tete_image", "expediteur", "destinataire", "sous_couvert", "mentions", "lieu", "date", "objet", "ref", "pj", "suivi_par", "signature", "signature_image"],
    style: { alinea: true, align: "both", lineSpacing: 276, paraSpacingAfter: 0, bodyBlankLine: true }
  },
  commercial: {
    label: "Commercial / Entreprise",
    icon: "briefcase",
    color: "#3ca66b",
    fields: ["en_tete_image", "expediteur", "destinataire", "lieu", "date", "objet", "ref", "signature", "signature_image"],
    style: { alinea: false, align: "both", lineSpacing: 276, paraSpacingAfter: 160, bodyBlankLine: false }
  },
  particulier: {
    label: "Particulier / LRAR",
    icon: "user",
    color: "#d68a3c",
    fields: ["expediteur", "destinataire", "mentions", "lieu", "date", "mode_envoi", "objet", "ref", "signature"],
    style: { alinea: true, align: "both", lineSpacing: 276, paraSpacingAfter: 0, bodyBlankLine: true }
  },
  note: {
    label: "Note de service",
    icon: "clipboard-list",
    color: "#9c5cd6",
    fields: ["en_tete_image", "titre_note", "de", "a", "date", "objet"],
    style: { alinea: false, align: "left", lineSpacing: 276, paraSpacingAfter: 120, bodyBlankLine: false, isNote: true }
  }
};
function isKnownTemplateKey(value) {
  return typeof value === "string" && value in TEMPLATES;
}
var FIELD_META = {
  en_tete_image: { label: "Logo / En-t\xEAte (chemin)", type: "text", placeholder: "Ressources/logo.png" },
  expediteur: { label: "Exp\xE9diteur", type: "textarea", placeholder: "Nom\nAdresse\nVille\u2026" },
  destinataire: { label: "Destinataire", type: "textarea", placeholder: "Nom\nOrganisme\nAdresse\u2026" },
  sous_couvert: { label: "Sous couvert de (S/C)", type: "text", placeholder: "Monsieur le Maire" },
  mentions: { label: "Mentions sp\xE9ciales", type: "text", placeholder: "LRAR, Confidentiel\u2026" },
  lieu: { label: "Lieu", type: "text", placeholder: "H\xF4tel de Ville" },
  date: { label: "Date", type: "text", placeholder: "20 juillet 2026" },
  objet: { label: "Objet", type: "text", placeholder: "Objet du courrier", required: true },
  ref: { label: "R\xE9f\xE9rence (chrono)", type: "text", placeholder: "G\xE9n\xE9r\xE9e automatiquement" },
  pj: { label: "Pi\xE8ces jointes (ex: [[doc.pdf]])", type: "text", placeholder: "[[document.pdf]]" },
  suivi_par: { label: "Dossier suivi par", type: "text", placeholder: "Jean Dupont" },
  mode_envoi: { label: "Mode d'envoi", type: "text", placeholder: "LRAR / Mail / Main propre" },
  signature: { label: "Signature", type: "textarea", placeholder: "Pr\xE9nom Nom\nAdjoint au Maire", rows: 2 },
  signature_image: { label: "Image signature (chemin)", type: "text", placeholder: "Ressources/signature.png" },
  titre_note: { label: "Titre de la note", type: "text", placeholder: "NOTE DE SERVICE" },
  de: { label: "De", type: "text", placeholder: "L'Adjoint au Maire" },
  a: { label: "\xC0", type: "text", placeholder: "Ensemble des chefs de service", required: true }
};
var FORMULES_APPEL = [
  "Madame, Monsieur,",
  "Monsieur le Maire,",
  "Madame la Maire,",
  "Monsieur le Pr\xE9fet,",
  "Madame la Directrice,",
  "Monsieur le Directeur,",
  "Cher coll\xE8gue,",
  "Ch\xE8r(e) ami(e),"
];
var FORMULES_POLITESSE = [
  "Je vous prie d\u2019agr\xE9er, Madame, Monsieur, l\u2019expression de mes salutations distingu\xE9es.",
  "Je vous prie de bien vouloir agr\xE9er, Monsieur le Maire, l\u2019expression de ma consid\xE9ration distingu\xE9e.",
  "Dans cette attente, je vous prie d'agr\xE9er, Madame, l'expression de mes salutations les meilleures.",
  "Veuillez agr\xE9er, Monsieur le Directeur, l\u2019expression de ma respectueuse consid\xE9ration.",
  "Je vous saurais gr\xE9 de bien vouloir donner une suite favorable \xE0 cette demande, et vous prie d'agr\xE9er l'expression de mes salutations distingu\xE9es."
];
var STATUTS = ["Brouillon", "\xC0 envoyer", "Envoy\xE9", "En attente", "R\xE9pondu", "Class\xE9"];
var CONTACT_FIELDS = [
  { key: "nom", label: "Nom", required: true },
  { key: "prenom", label: "Pr\xE9nom" },
  { key: "organisation", label: "Organisation" },
  { key: "fonction", label: "Fonction" },
  { key: "adresse", label: "Adresse", required: true },
  { key: "complement_adresse", label: "Compl\xE9ment d'adresse" },
  { key: "code_postal", label: "Code postal", required: true },
  { key: "ville", label: "Ville", required: true },
  { key: "pays", label: "Pays" },
  { key: "courriel", label: "Courriel" },
  { key: "telephone", label: "T\xE9l\xE9phone" },
  { key: "formule_appel", label: "Formule d'appel" },
  { key: "notes", label: "Notes" }
];

// src/utils/frontmatter.ts
var import_obsidian = require("obsidian");
function isBlankValue(value) {
  if (value === void 0) return true;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim() === "";
  }
  return String(value).trim() === "";
}
function getSuiviField(fm, key) {
  const suivi = fm.suivi;
  if (suivi && suivi[key] !== void 0) return suivi[key];
  return fm[key];
}
async function setSuiviField(app, file, key, value) {
  await app.fileManager.processFrontMatter(file, (fm) => {
    if (!fm.suivi) fm.suivi = {};
    const suivi = fm.suivi;
    if (!isBlankValue(value)) suivi[key] = value;
    else delete suivi[key];
    delete fm[key];
    if (Object.keys(fm.suivi).length === 0) delete fm.suivi;
    fm.updated = (/* @__PURE__ */ new Date()).toISOString();
  });
}
async function updateField(app, file, key, value) {
  await app.fileManager.processFrontMatter(file, (fm) => {
    if (value && value.trim() !== "") fm[key] = value.trim();
    else delete fm[key];
    fm.updated = (/* @__PURE__ */ new Date()).toISOString();
  });
}
function extractFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  try {
    const parsed = (0, import_obsidian.parseYaml)(match[1]);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}
function extractBody(content) {
  return content.replace(/^---\r?\n[\s\S]*?\r?\n---/, "").trim();
}

// src/utils/dynamic-vars.ts
function replaceDynamicVars(text, dataContext) {
  if (!text) return "";
  return text.replace(/\{\{([\w.]+)\}\}/g, (match, path) => {
    const parts = path.split(".");
    let val = dataContext;
    for (const p of parts) {
      const next = val && typeof val === "object" ? val[p] : void 0;
      if (next === void 0) return match;
      val = next;
    }
    if (!val) return "";
    if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") return String(val);
    return String(val);
  });
}

// src/utils/french-typography.ts
function cleanFrenchTypography(text) {
  if (!text) return "";
  const nbsp = "\xA0";
  const nbThinSp = "\u202F";
  return String(text).replace(/'/g, "\u2019").replace(/\b--\b/g, "\u2013").replace(/\b---\b/g, "\u2014").replace(/\b\.\.\.\b/g, "\u2026").replace(
    /([\wÀ-ÿ…!?.])([;:!?])/g,
    (_m, p1, p2) => p2 === ";" || p2 === "!" || p2 === "?" ? `${p1}${nbThinSp}${p2}` : `${p1}${nbsp}${p2}`
  ).replace(/(^|[\s(«])"([^"]+)"/g, `$1\xAB${nbsp}$2${nbsp}\xBB`).replace(/«[ \t]+/g, `\xAB${nbsp}`).replace(/[ \t]+»/g, `${nbsp}\xBB`);
}

// src/utils/expediteur.ts
function buildExpediteurBlock(settings) {
  const lines = [
    settings.expediteurNom,
    settings.expediteurOrganisation,
    settings.expediteurAdresse,
    settings.expediteurComplement,
    [settings.expediteurCodePostal, settings.expediteurVille].filter(Boolean).join(" "),
    settings.expediteurPays
  ];
  return lines.filter((line) => line && line.trim() !== "").join("\n");
}

// src/services/courrier-submission.ts
var import_obsidian3 = require("obsidian");

// src/export/export-path.ts
var import_obsidian2 = require("obsidian");
var UnsafeExportPathError = class extends Error {
};
function sanitizeFileBaseName(name, fallback = "Courrier") {
  const cleaned = (name || "").replace(/[\\/:*?"<>|]/g, "-").trim();
  return cleaned || fallback;
}
function assertSafeVaultPath(path) {
  if (path.startsWith("/") || path.startsWith("\\") || /^[a-zA-Z]:/.test(path)) {
    throw new UnsafeExportPathError(`Chemin d'export invalide (hors du coffre) : "${path}"`);
  }
  const normalized = (0, import_obsidian2.normalizePath)(path);
  if (normalized.split("/").includes("..")) {
    throw new UnsafeExportPathError(`Chemin d'export invalide (hors du coffre) : "${path}"`);
  }
  return normalized;
}
function resolveExportPath(app, folderPath, baseName, extension) {
  const safeBase = sanitizeFileBaseName(baseName);
  let fileName = `${safeBase}.${extension}`;
  let path = assertSafeVaultPath(folderPath ? `${folderPath}/${fileName}` : fileName);
  let counter = 1;
  while (app.vault.getAbstractFileByPath(path)) {
    fileName = `${safeBase}-${counter}.${extension}`;
    path = assertSafeVaultPath(folderPath ? `${folderPath}/${fileName}` : fileName);
    counter++;
  }
  return path;
}
function resolveFolderPath(app, parentPath, baseName) {
  const safeBase = sanitizeFileBaseName(baseName);
  let candidate = assertSafeVaultPath(parentPath ? `${parentPath}/${safeBase}` : safeBase);
  let counter = 1;
  while (app.vault.getAbstractFileByPath(candidate)) {
    candidate = assertSafeVaultPath(parentPath ? `${parentPath}/${safeBase}-${counter}` : `${safeBase}-${counter}`);
    counter++;
  }
  return candidate;
}

// src/services/courrier-submission.ts
function getPieceJointes(fm) {
  const value = fm.pj;
  if (Array.isArray(value)) return value.filter((v) => typeof v === "string" && v.trim() !== "");
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}
async function addPieceJointe(app, file, path) {
  const trimmed = path.trim();
  if (!trimmed) return;
  await app.fileManager.processFrontMatter(file, (fm) => {
    const current = getPieceJointes(fm);
    if (!current.includes(trimmed)) current.push(trimmed);
    fm.pj = current;
    fm.updated = (/* @__PURE__ */ new Date()).toISOString();
  });
}
async function removePieceJointe(app, file, path) {
  await app.fileManager.processFrontMatter(file, (fm) => {
    const remaining = getPieceJointes(fm).filter((p) => p !== path);
    if (remaining.length > 0) fm.pj = remaining;
    else delete fm.pj;
    fm.updated = (/* @__PURE__ */ new Date()).toISOString();
  });
}
function resolveVersionsEnvoyeesFolder(courrierPath) {
  const parent = courrierPath.includes("/") ? courrierPath.slice(0, courrierPath.lastIndexOf("/")) : "";
  const nestedSoumissions = parent.lastIndexOf("/Soumissions/");
  if (nestedSoumissions >= 0) return `${parent.slice(0, nestedSoumissions)}/Versions envoy\xE9es`;
  const SOUMISSIONS_SUFFIX = "/Soumissions";
  if (parent.endsWith(SOUMISSIONS_SUFFIX)) {
    return `${parent.slice(0, -SOUMISSIONS_SUFFIX.length)}/Versions envoy\xE9es`;
  }
  if (parent === "Soumissions") return "Versions envoy\xE9es";
  return parent ? `${parent}/Versions envoy\xE9es` : "Versions envoy\xE9es";
}
async function copyFolderContents(app, source, destination) {
  for (const child of source.children) {
    if (child instanceof import_obsidian3.TFile) {
      await app.vault.copy(child, resolveExportPath(app, destination, child.basename, child.extension));
    } else if (child instanceof import_obsidian3.TFolder) {
      const target = resolveFolderPath(app, destination, child.name);
      await app.vault.createFolder(target);
      await copyFolderContents(app, child, target);
    }
  }
}
async function markSubmissionAsSent(app, file, fm, dates = {}) {
  var _a, _b, _c;
  try {
    const versionsRoot = resolveVersionsEnvoyeesFolder(file.path);
    if (!app.vault.getAbstractFileByPath(versionsRoot)) {
      await app.vault.createFolder(versionsRoot);
    }
    const parentPath = (_b = (_a = file.parent) == null ? void 0 : _a.path) != null ? _b : "";
    const isNestedSubmission = /(^|\/)Soumissions\/.+/.test(parentPath);
    const submissionName = isNestedSubmission ? ((_c = file.parent) == null ? void 0 : _c.name) || file.basename : file.basename;
    const submissionFolder = resolveFolderPath(app, versionsRoot, submissionName);
    await app.vault.createFolder(submissionFolder);
    const targetLetterPath = resolveExportPath(app, submissionFolder, isNestedSubmission ? "Lettre" : file.basename, "md");
    await app.vault.copy(file, targetLetterPath);
    const packagePath = typeof fm.dossier_a_envoyer === "string" ? fm.dossier_a_envoyer : "";
    if (packagePath) {
      const packageFolder = app.vault.getAbstractFileByPath(packagePath);
      if (packageFolder instanceof import_obsidian3.TFolder) {
        const sentPackage = `${submissionFolder}/Dossier \xE0 envoyer`;
        await app.vault.createFolder(sentPackage);
        await copyFolderContents(app, packageFolder, sentPackage);
      }
    }
    const pieceJointes = getPieceJointes(fm);
    if (!packagePath && pieceJointes.length > 0) {
      const pjFolder = resolveFolderPath(app, submissionFolder, "Pi\xE8ces jointes");
      await app.vault.createFolder(pjFolder);
      for (const pjPath of pieceJointes) {
        const pjFile = app.vault.getAbstractFileByPath(pjPath);
        if (!(pjFile instanceof import_obsidian3.TFile)) continue;
        const targetPjPath = resolveExportPath(app, pjFolder, pjFile.basename, pjFile.extension);
        await app.vault.copy(pjFile, targetPjPath);
      }
    }
    await app.fileManager.processFrontMatter(file, (fm2) => {
      if (!fm2.suivi) fm2.suivi = {};
      fm2.suivi.statut = "Envoy\xE9";
      fm2.suivi.date_envoi = dates.dateEnvoi || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      if (dates.dateRelance) fm2.suivi.date_relance = dates.dateRelance;
      fm2.updated = (/* @__PURE__ */ new Date()).toISOString();
    });
    new import_obsidian3.Notice(`Soumission marqu\xE9e comme envoy\xE9e \u2014 copi\xE9e dans ${submissionFolder}.`);
    return { success: true, folder: submissionFolder };
  } catch (err) {
    console.error(err);
    const message = `Erreur lors du marquage comme envoy\xE9 : ${err instanceof Error ? err.message : String(err)}`;
    new import_obsidian3.Notice(message);
    return { success: false, message };
  }
}

// src/services/validation.ts
function validateBeforeExport(fm, template) {
  const missing = [];
  for (const key of template.fields) {
    const meta = FIELD_META[key];
    if ((meta == null ? void 0 : meta.required) && !fm[key]) missing.push(meta.label);
  }
  return missing;
}

// src/utils/minizip.ts
var MiniZip = class {
  constructor() {
    this.files = [];
  }
  addFile(name, content) {
    const data = typeof content === "string" ? new TextEncoder().encode(content) : new Uint8Array(content);
    this.files.push({ name, data });
  }
  crc32(r) {
    const table = [];
    for (let a = 0; a < 256; a++) {
      let c = a;
      for (let e = 0; e < 8; e++) c = 1 & c ? 3988292384 ^ c >>> 1 : c >>> 1;
      table[a] = c;
    }
    let n = -1;
    for (let t = 0; t < r.length; t++) n = n >>> 8 ^ table[255 & (n ^ r[t])];
    return -1 ^ n;
  }
  generate() {
    const parts = [];
    const cd = [];
    let offset = 0;
    for (const f of this.files) {
      const nameBytes = new TextEncoder().encode(f.name);
      const crc = this.crc32(f.data);
      const size = f.data.length;
      const h = new Uint8Array(30 + nameBytes.length);
      const view = new DataView(h.buffer);
      view.setUint32(0, 67324752, true);
      view.setUint16(4, 20, true);
      view.setUint16(8, 0, true);
      view.setUint32(14, crc, true);
      view.setUint32(18, size, true);
      view.setUint32(22, size, true);
      view.setUint16(26, nameBytes.length, true);
      h.set(nameBytes, 30);
      parts.push(h, f.data);
      const c = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(c.buffer);
      cv.setUint32(0, 33639248, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      c.set(nameBytes, 46);
      cd.push(c);
      offset += h.length + size;
    }
    const cdOffset = offset;
    const cdSize = cd.reduce((s, p2) => s + p2.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 101010256, true);
    ev.setUint16(8, this.files.length, true);
    ev.setUint16(10, this.files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdOffset, true);
    const totalLen = offset + cdSize + 22;
    const out = new Uint8Array(totalLen);
    let p = 0;
    for (const part of parts) {
      out.set(part, p);
      p += part.length;
    }
    for (const c of cd) {
      out.set(c, p);
      p += c.length;
    }
    out.set(eocd, p);
    return out.buffer;
  }
};

// src/export/docx-builder.ts
function escapeXml(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function buildBodyParagraphBlocks(bodyRaw) {
  return bodyRaw.split(/\n\s*\n/).map((block) => block.trim()).filter((block) => block.length > 0);
}
function buildImageXml(image, relationId, align) {
  if (!image) return "";
  return `<w:p><w:pPr><w:jc w:val="${align}"/></w:pPr><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1200000" cy="600000"/><wp:docPr id="${relationId}" name="Image"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="Image"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relationId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1200000" cy="600000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}
function buildDocxBuffer(data) {
  var _a, _b;
  const {
    style,
    bodyRaw,
    expediteur,
    destinataire,
    lieu,
    dateStr,
    objet,
    ref,
    pj,
    suiviPar,
    sousCouvert,
    modeEnvoi,
    mentions,
    signature,
    titreNote,
    de,
    a,
    signatureImage,
    headerImage
  } = data;
  const dateLieu = `Fait \xE0 ${lieu}, ${dateStr}`;
  const fontName = data.fontFamily || style.font || "Garamond";
  const fontSize = data.fontSize || "22";
  const marginDxa = data.marginDxa || "1417";
  const FONT_RUN = `<w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:cs="${fontName}"/>`;
  const linesToRuns = (text, baseBold = false) => {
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
          bold = true;
          italic = true;
          t = t.slice(3, -3);
        } else if (t.startsWith("**") && t.endsWith("**")) {
          bold = true;
          t = t.slice(2, -2);
        } else if (t.startsWith("*") && t.endsWith("*")) {
          italic = true;
          t = t.slice(1, -1);
        } else if (t.startsWith("~~") && t.endsWith("~~")) {
          strike = true;
          t = t.slice(2, -2);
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
  const pPr = (spacingBefore = "0", extra = "") => `<w:pPr><w:spacing w:line="${style.lineSpacing}" w:lineRule="auto" w:before="${spacingBefore}" w:after="${style.paraSpacingAfter}"/><w:jc w:val="${jcVal}"/>${extra}</w:pPr>`;
  const ALINEA = style.alinea ? '<w:ind w:firstLine="567"/>' : "";
  const emptyP = (spacingBefore = "0") => `<w:p><w:pPr><w:spacing w:before="${spacingBefore}" w:after="0"/></w:pPr></w:p>`;
  const boldRunXml = (label, value) => !value ? "" : `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${label} : </w:t></w:r><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">${escapeXml(value)}</w:t></w:r></w:p>`;
  const pjImprimable = cleanFrenchTypography(String(pj).replace(/\[\[(.*?)\]\]/g, "$1").replace(/\|.*/g, ""));
  const paragraphBlocks = buildBodyParagraphBlocks(bodyRaw);
  const bodyXml = paragraphBlocks.map((block, idx) => {
    const headingMatch = /^(#{1,6})\s+(.*)/.exec(block);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const size = 32 - level * 2;
      return `<w:p><w:pPr><w:spacing w:before="240" w:after="120"/><w:jc w:val="left"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(headingMatch[2])}</w:t></w:r></w:p>`;
    }
    if (/^(\s*)-\s/.exec(block)) {
      const listItems = block.split("\n").filter((l) => l.trim().length > 0);
      return listItems.map((line) => {
        const match = /^(\s*)-\s(.*)/.exec(line);
        if (!match) return `<w:p>${pPr("0", ALINEA)}${linesToRuns(cleanFrenchTypography(line), false)}</w:p>`;
        const spaces = match[1].length;
        const ilvl = Math.min(Math.floor(spaces / 2), 8);
        return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="0" w:line="${style.lineSpacing}" w:lineRule="auto"/><w:jc w:val="${jcVal}"/></w:pPr>${linesToRuns(cleanFrenchTypography(match[2]), false)}</w:p>`;
      }).join("\n");
    } else if (/^\d+\.\s/.exec(block)) {
      const listItems = block.split("\n").map((l) => l.replace(/^\d+\.\s/, "").trim());
      return listItems.map(
        (item) => `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:spacing w:after="0" w:line="${style.lineSpacing}" w:lineRule="auto"/><w:jc w:val="${jcVal}"/></w:pPr>${linesToRuns(cleanFrenchTypography(item), false)}</w:p>`
      ).join("\n");
    } else if (block.startsWith("> ")) {
      return `<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="12" w:space="10" w:color="A0A0A0"/></w:pBdr><w:ind w:left="400"/><w:spacing w:before="120" w:after="120"/></w:pPr>${linesToRuns(cleanFrenchTypography(block.replace(/^>\s?/gm, "")), false)}</w:p>`;
    } else {
      const paragraph = `<w:p>${pPr("0", ALINEA)}${linesToRuns(cleanFrenchTypography(block), false)}</w:p>`;
      return idx === 0 ? paragraph : style.bodyBlankLine ? `${emptyP("0")}
${paragraph}` : paragraph;
    }
  }).join("\n");
  const sigImageXml = buildImageXml(signatureImage, "rIdSigImage", "right");
  const headerImageXml = buildImageXml(headerImage, "rIdHeaderImage", "center");
  const sigExt = (_a = signatureImage == null ? void 0 : signatureImage.ext) != null ? _a : "png";
  const headerExt = (_b = headerImage == null ? void 0 : headerImage.ext) != null ? _b : "png";
  let docXml;
  if (style.isNote) {
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${headerImageXml}<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:b/><w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">${escapeXml(titreNote)}</w:t></w:r></w:p>${boldRunXml("DE", de)}${boldRunXml("\xC0", a)}${boldRunXml("DATE", dateLieu)}${boldRunXml("OBJET", objet)}${emptyP("240")}${bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${marginDxa}" w:right="${marginDxa}" w:bottom="${marginDxa}" w:left="${marginDxa}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  } else {
    const rightPPr = (spacingBefore) => `<w:pPr><w:spacing w:line="${style.lineSpacing}" w:lineRule="auto" w:before="${spacingBefore}" w:after="0"/><w:ind w:left="5386"/></w:pPr>`;
    docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${headerImageXml}${mentions ? `<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(mentions.toUpperCase())}</w:t></w:r></w:p>` : ""}<w:p>${pPr()}${linesToRuns(expediteur, false)}</w:p>${sousCouvert ? `<w:p>${pPr("120")}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">S/C de ${escapeXml(sousCouvert)}</w:t></w:r></w:p>` : ""}<w:p>${rightPPr("480")}${linesToRuns(destinataire, true)}</w:p><w:p>${rightPPr("240")}${linesToRuns(dateLieu, false)}</w:p>${emptyP("480")}${modeEnvoi ? `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(modeEnvoi)}</w:t></w:r></w:p>` : ""}${boldRunXml("Objet", objet)}${boldRunXml("R\xE9f.", ref)}${boldRunXml("PJ", pjImprimable)}${suiviPar ? `<w:p>${pPr()}<w:r><w:rPr>${FONT_RUN}<w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:t xml:space="preserve">Dossier suivi par : ${escapeXml(suiviPar)}</w:t></w:r></w:p>` : ""}${emptyP("360")}${bodyXml}${emptyP("480")}<w:p>${rightPPr("0")}${linesToRuns(signature, false)}</w:p>${sigImageXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${marginDxa}" w:right="${marginDxa}" w:bottom="${marginDxa}" w:left="${marginDxa}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  }
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${signatureImage ? `<Default Extension="${sigExt === "jpeg" ? "jpg" : "png"}" ContentType="image/${sigExt}"/>` : ""}${headerImage && headerExt !== sigExt ? `<Default Extension="${headerExt === "jpeg" ? "jpg" : "png"}" ContentType="image/${headerExt}"/>` : ""}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${signatureImage ? `<Relationship Id="rIdSigImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/signature.${sigExt === "jpeg" ? "jpg" : "png"}"/>` : ""}${headerImage ? `<Relationship Id="rIdHeaderImage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/header.${headerExt === "jpeg" ? "jpg" : "png"}"/>` : ""}<Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>`;
  const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/><w:lvlText w:val="o"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="2"><w:numFmt w:val="bullet"/><w:lvlText w:val="\u25AA"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="2160" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="3"><w:numFmt w:val="bullet"/><w:lvlText w:val="-"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="2880" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num></w:numbering>`;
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

// src/export/docx-export.ts
function asString(value) {
  return typeof value === "string" ? value : "";
}
function formatPieceJointes(fm) {
  return getPieceJointes(fm).map((path) => path.split("/").pop() || path).join(", ");
}
function formatText(value) {
  if (!value) return "";
  if (Array.isArray(value)) {
    return value.map((v) => cleanFrenchTypography(toStringSafe(v))).join("\n");
  }
  return cleanFrenchTypography(toStringSafe(value));
}
function toStringSafe(value) {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return String(value);
}
async function prepareExportData(app, settings, file) {
  const rawContent = await app.vault.read(file);
  const cache = app.metadataCache.getFileCache(file);
  const fm = cache && cache.frontmatter ? cache.frontmatter : extractFrontmatter(rawContent);
  const modelKey = typeof fm.modele === "string" && fm.modele in TEMPLATES ? fm.modele : "administratif";
  const template = TEMPLATES[modelKey];
  const bodyExtracted = extractBody(rawContent);
  const context = { ...fm };
  const destRaw = fm.destinataire;
  if (typeof destRaw === "string") {
    const lines = destRaw.split("\n");
    context.destinataire = { nom: lines[0] || "", adresse: lines[1] || "" };
  } else {
    context.destinataire = destRaw;
  }
  const expRaw = fm.expediteur;
  if (typeof expRaw === "string") {
    const lines = expRaw.split("\n");
    context.expediteur = { nom: lines[0] || "", adresse: lines[1] || "" };
  } else {
    context.expediteur = expRaw;
  }
  const bodyRaw = replaceDynamicVars(bodyExtracted, context);
  const dateField = asString(fm.date);
  const defaultExpediteur = cleanFrenchTypography(buildExpediteurBlock(settings));
  const expediteurText = formatText(fm.expediteur) || defaultExpediteur;
  return {
    fm,
    template,
    bodyRaw,
    expediteur: expediteurText,
    destinataire: formatText(fm.destinataire),
    lieu: cleanFrenchTypography(asString(fm.lieu) || settings.expediteurLieuSignature || "H\xF4tel de Ville"),
    dateStr: dateField ? `le ${cleanFrenchTypography(dateField)}` : `le ${(/* @__PURE__ */ new Date()).toLocaleDateString("fr-FR")}`,
    objet: cleanFrenchTypography(asString(fm.objet)),
    ref: cleanFrenchTypography(asString(fm.ref) || asString(fm.reference)),
    // `fm.pj` est désormais une liste de chemins vault (Lot 14C, voir
    // `getPieceJointes`/`courrier-submission.ts`) plutôt qu'un texte libre
    // — affichée ici par noms de fichier, séparés par une virgule. Un
    // ancien courrier avec `pj` en simple chaîne reste lu tel quel
    // (`getPieceJointes` normalise les deux formes), fidèle à l'original
    // pour ce cas précis.
    pj: cleanFrenchTypography(formatPieceJointes(fm) || asString(fm.pieces_jointes)),
    suiviPar: cleanFrenchTypography(asString(fm.suivi_par)),
    sousCouvert: cleanFrenchTypography(asString(fm.sous_couvert)),
    modeEnvoi: cleanFrenchTypography(asString(getSuiviField(fm, "mode_envoi")) || asString(fm.mode_envoi)),
    mentions: cleanFrenchTypography(asString(fm.mentions)),
    signature: formatText(fm.signature) || expediteurText,
    titreNote: cleanFrenchTypography(asString(fm.titre_note) || "NOTE DE SERVICE"),
    de: cleanFrenchTypography(asString(fm.de)),
    a: cleanFrenchTypography(asString(fm.a)),
    enTeteImage: asString(fm.en_tete_image) || settings.expediteurEnTeteImage,
    signatureImagePath: asString(fm.signature_image) || settings.expediteurSignatureImage
  };
}
async function loadDocxImage(app, imagePath) {
  var _a;
  if (!imagePath) return null;
  const abstractFile = app.vault.getAbstractFileByPath(imagePath);
  if (!(abstractFile instanceof import_obsidian4.TFile)) return null;
  try {
    const data = await app.vault.readBinary(abstractFile);
    const lastExt = (_a = imagePath.split(".").pop()) == null ? void 0 : _a.toLowerCase();
    const ext = lastExt === "jpg" || lastExt === "jpeg" ? "jpeg" : "png";
    return { data: new Uint8Array(data), ext };
  } catch (e) {
    return null;
  }
}
async function exportCourrierDocx(app, settings, file) {
  try {
    const data = await prepareExportData(app, settings, file);
    const missing = validateBeforeExport(data.fm, data.template);
    if (missing.length > 0) {
      const message = `Export impossible \u2014 champ(s) requis manquant(s) : ${missing.join(", ")}`;
      new import_obsidian4.Notice(message);
      return { success: false, message };
    }
    const [signatureImage, headerImage] = await Promise.all([
      loadDocxImage(app, data.signatureImagePath),
      loadDocxImage(app, data.enTeteImage)
    ]);
    const buffer = buildDocxBuffer({
      style: data.template.style,
      bodyRaw: data.bodyRaw,
      expediteur: data.expediteur,
      destinataire: data.destinataire,
      lieu: data.lieu,
      dateStr: data.dateStr,
      objet: data.objet,
      ref: data.ref,
      pj: data.pj,
      suiviPar: data.suiviPar,
      sousCouvert: data.sousCouvert,
      modeEnvoi: data.modeEnvoi,
      mentions: data.mentions,
      signature: data.signature,
      titreNote: data.titreNote,
      de: data.de,
      a: data.a,
      signatureImage,
      headerImage,
      fontFamily: settings.fontFamily,
      fontSize: settings.fontSize,
      marginDxa: settings.marginDxa
    });
    const packagePath = asString(data.fm.dossier_a_envoyer);
    const folderPath = packagePath || (file.parent ? file.parent.path : "");
    const projectName = asString(data.fm.projet);
    const recipientName = asString(data.fm.destinataire_nom) || asString(data.fm.destinataire).split("\n")[0];
    const exportBaseName = packagePath && projectName && recipientName ? `Lettre - ${projectName} - ${recipientName}` : file.basename;
    const path = resolveExportPath(app, folderPath, exportBaseName, "docx");
    await app.vault.createBinary(path, buffer);
    new import_obsidian4.Notice(`Courrier export\xE9 en .docx : ${path}`);
    return { success: true, path };
  } catch (err) {
    console.error(err);
    const message = `Erreur d'export DOCX : ${err instanceof Error ? err.message : String(err)}`;
    new import_obsidian4.Notice(message);
    return { success: false, message };
  }
}

// src/export/print-view.ts
var import_obsidian5 = require("obsidian");

// src/export/print-render.ts
function escapeHtml(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function inlineMarkdownToHtml(escaped) {
  return escaped.replace(/\*\*\*(.*?)\*\*\*/g, "<b><i>$1</i></b>").replace(/\*\*(.*?)\*\*/g, "<b>$1</b>").replace(/\*(.*?)\*/g, "<i>$1</i>").replace(/~~(.*?)~~/g, "<strike>$1</strike>").replace(/\n/g, "<br>");
}
function uint8ToBase64(bytes) {
  let binary = "";
  const chunkSize = 32768;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
function imageTag(image, className) {
  if (!image) return "";
  const base64 = uint8ToBase64(image.data);
  return `<img class="${className}" src="data:image/${image.ext};base64,${base64}" alt="">`;
}
function blockToHtml(block, alinea, justify) {
  const headingMatch = /^(#{1,6})\s+(.*)/.exec(block);
  if (headingMatch) {
    const level = headingMatch[1].length;
    return `<h${level}>${escapeHtml(headingMatch[2])}</h${level}>`;
  }
  if (/^(\s*)-\s/.exec(block)) {
    const items = block.split("\n").filter((l) => l.trim().length > 0).map((l) => `<li>${inlineMarkdownToHtml(escapeHtml(l.replace(/^\s*-\s?/, "")))}</li>`).join("");
    return `<ul>${items}</ul>`;
  }
  if (/^\d+\.\s/.exec(block)) {
    const items = block.split("\n").map((l) => `<li>${inlineMarkdownToHtml(escapeHtml(l.replace(/^\d+\.\s/, "")))}</li>`).join("");
    return `<ol>${items}</ol>`;
  }
  if (block.startsWith("> ")) {
    const quoted = block.replace(/^>\s?/gm, "");
    return `<blockquote>${inlineMarkdownToHtml(escapeHtml(quoted))}</blockquote>`;
  }
  const classNames = ["courrier-print-p", justify ? "courrier-print-justify" : "courrier-print-left", alinea ? "courrier-print-alinea" : ""].filter(Boolean).join(" ");
  return `<div class="${classNames}">${inlineMarkdownToHtml(escapeHtml(block))}</div>`;
}
function buildPrintHtml(data) {
  const {
    style,
    bodyRaw,
    expediteur,
    destinataire,
    lieu,
    dateStr,
    objet,
    ref,
    pj,
    suiviPar,
    sousCouvert,
    modeEnvoi,
    mentions,
    signature,
    titreNote,
    de,
    a,
    signatureImage,
    headerImage
  } = data;
  const justify = style.align !== "left";
  const headerImg = imageTag(headerImage, "courrier-print-header-image");
  const sigImg = imageTag(signatureImage, "courrier-print-signature-image");
  const pjImprimable = String(pj).replace(/\[\[(.*?)(?:\|.*?)?\]\]/g, "$1").replace(/\|.*/g, "");
  const bodyHtml = buildBodyParagraphBlocks(bodyRaw).map((block) => blockToHtml(block, style.alinea, justify)).join("");
  const rootStyle = `--courrier-print-font-family: ${escapeHtml(data.fontFamily || "Garamond")}; --courrier-print-font-size: ${parseInt(data.fontSize, 10) / 2 || 11}pt;`;
  if (style.isNote) {
    return `<div class="courrier-print-page courrier-print-note" style="${rootStyle}">` + headerImg + `<h1 class="courrier-print-note-title">${escapeHtml(titreNote)}</h1><div class="courrier-print-meta">` + (de ? `<div><strong>DE :</strong> ${escapeHtml(de)}</div>` : "") + (a ? `<div><strong>\xC0 :</strong> ${escapeHtml(a)}</div>` : "") + `<div><strong>DATE :</strong> Fait \xE0 ${escapeHtml(lieu)}, ${escapeHtml(dateStr)}</div>` + (objet ? `<div><strong>OBJET :</strong> ${escapeHtml(objet)}</div>` : "") + `</div><div class="courrier-print-body">${bodyHtml}</div></div>`;
  }
  return `<div class="courrier-print-page" style="${rootStyle}">` + headerImg + (mentions ? `<div class="courrier-print-mentions">${escapeHtml(mentions.toUpperCase())}</div>` : "") + `<div class="courrier-print-exp">${inlineMarkdownToHtml(escapeHtml(expediteur))}</div><div class="courrier-print-dest">${inlineMarkdownToHtml(escapeHtml(destinataire))}</div><div class="courrier-print-clear"></div>` + (sousCouvert ? `<div class="courrier-print-souscouvert">S/C de ${escapeHtml(sousCouvert)}</div>` : "") + `<div class="courrier-print-date">Fait \xE0 ${escapeHtml(lieu)}, ${escapeHtml(dateStr)}</div>` + (modeEnvoi ? `<div class="courrier-print-modeenvoi">${escapeHtml(modeEnvoi)}</div>` : "") + `<div class="courrier-print-meta">` + (objet ? `<div><strong>Objet :</strong> ${escapeHtml(objet)}</div>` : "") + (ref ? `<div><strong>R\xE9f. :</strong> ${escapeHtml(ref)}</div>` : "") + (pjImprimable ? `<div><strong>PJ :</strong> ${escapeHtml(pjImprimable)}</div>` : "") + (suiviPar ? `<div>Dossier suivi par : ${escapeHtml(suiviPar)}</div>` : "") + `</div><div class="courrier-print-body">${bodyHtml}</div><div class="courrier-print-signature">${inlineMarkdownToHtml(escapeHtml(signature))}${sigImg}</div></div>`;
}

// src/export/print-view.ts
function checkPrintAvailability(win) {
  if (import_obsidian5.Platform.isMobile) {
    return { available: false, reason: "L'impression n'est pas disponible sur mobile \u2014 utilisez un ordinateur pour enregistrer ce courrier en PDF." };
  }
  const target = win != null ? win : typeof window !== "undefined" ? window : void 0;
  if (!target || typeof target.print !== "function") {
    return { available: false, reason: "L'impression n'est pas disponible sur cette plateforme." };
  }
  return { available: true };
}
async function preparePrintView(app, settings, file) {
  var _a;
  try {
    const data = await prepareExportData(app, settings, file);
    const missing = validateBeforeExport(data.fm, data.template);
    if (missing.length > 0) {
      return { success: false, message: `Impression impossible \u2014 champ(s) requis manquant(s) : ${missing.join(", ")}` };
    }
    const [signatureImage, headerImage] = await Promise.all([
      loadDocxImage(app, data.signatureImagePath),
      loadDocxImage(app, data.enTeteImage)
    ]);
    const html = buildPrintHtml({
      style: data.template.style,
      bodyRaw: data.bodyRaw,
      expediteur: data.expediteur,
      destinataire: data.destinataire,
      lieu: data.lieu,
      dateStr: data.dateStr,
      objet: data.objet,
      ref: data.ref,
      pj: data.pj,
      suiviPar: data.suiviPar,
      sousCouvert: data.sousCouvert,
      modeEnvoi: data.modeEnvoi,
      mentions: data.mentions,
      signature: data.signature,
      titreNote: data.titreNote,
      de: data.de,
      a: data.a,
      signatureImage,
      headerImage,
      fontFamily: settings.fontFamily,
      fontSize: settings.fontSize
    });
    const project = typeof data.fm.projet === "string" ? data.fm.projet : "";
    const recipient = typeof data.fm.destinataire_nom === "string" ? data.fm.destinataire_nom : typeof data.fm.destinataire === "string" ? data.fm.destinataire.split("\n")[0] : "";
    const recommendedFileName = project && recipient ? `Lettre - ${project} - ${recipient}.pdf` : `${file.basename}.pdf`;
    return {
      success: true,
      html,
      recommendedFileName,
      destinationFolderPath: typeof data.fm.dossier_a_envoyer === "string" ? data.fm.dossier_a_envoyer : ((_a = file.parent) == null ? void 0 : _a.path) || ""
    };
  } catch (err) {
    console.error(err);
    const message = `Erreur de pr\xE9paration de l'impression : ${err instanceof Error ? err.message : String(err)}`;
    return { success: false, message };
  }
}
var PRINT_AREA_CLASS = "courrier-print-area";
var PRINT_BODY_CLASS = "courrier-printing";
var PRINT_STYLE_CLASS = "courrier-print-runtime-style";
var PRINT_RUNTIME_CSS = `
.${PRINT_AREA_CLASS} {
  display: block; position: fixed; left: -100000px; top: 0;
  width: 210mm; height: auto; visibility: visible; opacity: 1;
  overflow: visible; background: #fff; color: #000; pointer-events: none;
}
@media print {
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body.${PRINT_BODY_CLASS} > :not(.${PRINT_AREA_CLASS}) { display: none !important; }
  body.${PRINT_BODY_CLASS} > .${PRINT_AREA_CLASS} {
    display: block !important; visibility: visible !important; opacity: 1 !important;
    position: static !important; inset: auto !important; width: auto !important;
    height: auto !important; overflow: visible !important; color: #000 !important;
    background: #fff !important; pointer-events: auto !important;
  }
  body.${PRINT_BODY_CLASS} > .${PRINT_AREA_CLASS},
  body.${PRINT_BODY_CLASS} > .${PRINT_AREA_CLASS} * {
    visibility: visible !important; opacity: 1 !important; color: #000;
  }
  @page { size: A4; margin: 2cm; }
}`;
function defaultInsertHtml(container, html, doc) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  for (const node of Array.from(parsed.body.childNodes)) {
    container.appendChild(doc.importNode(node, true));
  }
}
function installRuntimePrintStyle(doc) {
  const existing = doc.querySelector ? doc.querySelector(`.${PRINT_STYLE_CLASS}`) : null;
  if (existing) return existing;
  if (!doc.head) return null;
  const style = doc.createElement("style");
  style.className = PRINT_STYLE_CLASS;
  style.textContent = PRINT_RUNTIME_CSS;
  doc.head.appendChild(style);
  return style;
}
async function waitForPrintAssets(doc, area) {
  var _a, _b, _c;
  const fontsReady = (_a = doc.fonts) == null ? void 0 : _a.ready;
  const images = Array.from((_c = (_b = area.querySelectorAll) == null ? void 0 : _b.call(area, "img")) != null ? _c : []);
  const imagePromises = images.filter((image) => !image.complete).map(
    (image) => new Promise((resolve) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => resolve(), { once: true });
    })
  );
  const assets = Promise.all([fontsReady != null ? fontsReady : Promise.resolve(), ...imagePromises]).then(() => void 0);
  await new Promise((resolve) => {
    const timer = globalThis.setTimeout(resolve, 3e3);
    void assets.finally(() => {
      globalThis.clearTimeout(timer);
      resolve();
    });
  });
}
function hasPrintableContent(html) {
  return /<img\b/i.test(html) || html.replace(/<[^>]*>/g, "").replace(/&nbsp;|\s/gi, "").length > 0;
}
function waitForNextPaint(win) {
  return new Promise((resolve) => {
    const raf = win && win.requestAnimationFrame;
    if (!raf) {
      resolve();
      return;
    }
    raf(() => {
      raf(() => resolve());
    });
  });
}
function removeExistingPrintArea(doc) {
  var _a;
  (_a = doc.body.querySelector(`.${PRINT_AREA_CLASS}`)) == null ? void 0 : _a.remove();
}
async function printCourrier(app, settings, file, options = {}) {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  const win = (_a = options.win) != null ? _a : typeof window !== "undefined" ? window : void 0;
  const doc = (_b = options.doc) != null ? _b : typeof document !== "undefined" ? document : void 0;
  const insertHtml = (_c = options.insertHtml) != null ? _c : defaultInsertHtml;
  const availability = checkPrintAvailability(win);
  if (!availability.available) {
    const message = (_d = availability.reason) != null ? _d : "Impression indisponible.";
    new import_obsidian5.Notice(message, 6e3);
    return { success: false, message };
  }
  if (!win || !(doc == null ? void 0 : doc.body)) {
    const message = "Impression impossible : la fen\xEAtre Obsidian ne fournit pas de document actif pour pr\xE9parer la page.";
    new import_obsidian5.Notice(message, 8e3);
    return { success: false, message };
  }
  const prepared = await preparePrintView(app, settings, file);
  if (!prepared.success) {
    new import_obsidian5.Notice(prepared.message, 6e3);
    return prepared;
  }
  if (!hasPrintableContent(prepared.html)) {
    const message = "Impression impossible : le courrier ne contient aucun contenu imprimable.";
    new import_obsidian5.Notice(message, 8e3);
    return { success: false, message };
  }
  let printArea = null;
  let runtimeStyle = null;
  let cleanupTimer;
  try {
    removeExistingPrintArea(doc);
    runtimeStyle = installRuntimePrintStyle(doc);
    printArea = doc.createElement("div");
    printArea.className = PRINT_AREA_CLASS;
    doc.body.appendChild(printArea);
    insertHtml(printArea, prepared.html, doc);
    void printArea.offsetHeight;
    await waitForPrintAssets(doc, printArea);
    const area = printArea;
    const cleanup = () => {
      var _a2, _b2;
      if (cleanupTimer !== void 0) (_a2 = win.clearTimeout) == null ? void 0 : _a2.call(win, cleanupTimer);
      area.remove();
      runtimeStyle == null ? void 0 : runtimeStyle.remove();
      (_b2 = doc.body.classList) == null ? void 0 : _b2.remove(PRINT_BODY_CLASS);
    };
    (_e = doc.body.classList) == null ? void 0 : _e.add(PRINT_BODY_CLASS);
    win.addEventListener(
      "afterprint",
      cleanup,
      { once: true }
    );
    cleanupTimer = (_f = win.setTimeout) == null ? void 0 : _f.call(win, cleanup, 12e4);
    await waitForNextPaint(win);
    (_g = win.focus) == null ? void 0 : _g.call(win);
    new import_obsidian5.Notice(`Dans la bo\xEEte macOS, choisissez \xAB Enregistrer au format PDF\u2026 \xBB \u2014 nom conseill\xE9 : ${prepared.recommendedFileName} \u2014 destination : ${prepared.destinationFolderPath || "dossier du courrier"}.`, 1e4);
    win.print();
    return { success: true };
  } catch (err) {
    printArea == null ? void 0 : printArea.remove();
    runtimeStyle == null ? void 0 : runtimeStyle.remove();
    (_h = doc.body.classList) == null ? void 0 : _h.remove(PRINT_BODY_CLASS);
    console.error(err);
    const message = `Impression impossible : la fen\xEAtre Obsidian n'a pas pu ouvrir la bo\xEEte syst\xE8me (${err instanceof Error ? err.message : String(err)}). Vous pouvez essayer la commande syst\xE8me Imprimer apr\xE8s avoir rouvert le courrier.`;
    new import_obsidian5.Notice(message, 8e3);
    return { success: false, message };
  }
}

// src/views/courrier-panel-view.ts
var import_obsidian14 = require("obsidian");

// src/modals/new-courrier-modal.ts
var import_obsidian9 = require("obsidian");

// src/services/templates-folder.ts
var import_obsidian6 = require("obsidian");
function getTextTemplates(app, settings) {
  const folderPath = settings.modelesFolder;
  const rootFolder = app.vault.getAbstractFileByPath(folderPath);
  const templates = [];
  if (!(rootFolder instanceof import_obsidian6.TFolder)) return templates;
  const scanFolder = (folder, prefix = "") => {
    for (const child of folder.children) {
      if (child instanceof import_obsidian6.TFolder) {
        scanFolder(child, prefix ? `${prefix} / ${child.name}` : child.name);
      } else if (child instanceof import_obsidian6.TFile && child.extension === "md") {
        const displayName = prefix ? `${prefix} / ${child.basename}` : child.basename;
        templates.push({ name: child.basename, displayName, path: child.path });
      }
    }
  };
  scanFolder(rootFolder);
  return templates;
}

// src/services/courrier-files.ts
var import_obsidian7 = require("obsidian");

// src/services/chrono.ts
async function nextChronoRef(host) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  host.settings.chrono = host.settings.chrono || {};
  const current = host.settings.chrono[year] || 0;
  const next = current + 1;
  host.settings.chrono[year] = next;
  await host.saveSettings();
  return `${year}-${String(next).padStart(3, "0")}`;
}

// src/services/courrier-files.ts
async function ensureFolder(app, path) {
  if (!path) return;
  if (!app.vault.getAbstractFileByPath(path)) {
    await app.vault.createFolder(path);
  }
}
async function copyPieceJointes(app, folderPath, baseName, sourcePaths, exportEditorialDocumentDocx) {
  if (sourcePaths.length === 0) return [];
  const destination = baseName ? resolveFolderPath(app, folderPath, `${baseName} - Pi\xE8ces jointes`) : folderPath;
  await ensureFolder(app, destination);
  const copiedPaths = [];
  for (const sourcePath of sourcePaths) {
    const sourceFile = app.vault.getAbstractFileByPath(sourcePath);
    if (!(sourceFile instanceof import_obsidian7.TFile)) continue;
    if (exportEditorialDocumentDocx && sourceFile.extension === "md") {
      const exportedPath = await exportEditorialDocumentDocx(sourceFile.path, destination, sourceFile.basename);
      if (exportedPath) copiedPaths.push(exportedPath);
      continue;
    }
    const targetPath = resolveExportPath(app, destination, sourceFile.basename, sourceFile.extension);
    await app.vault.copy(sourceFile, targetPath);
    copiedPaths.push(targetPath);
  }
  return copiedPaths;
}
function submissionFolderName(projectName, recipientName) {
  return sanitizeFileBaseName(`${projectName} - ${recipientName}`, "Soumission");
}
async function resolveTemplateBody(app, templatePath) {
  if (!templatePath) return "";
  const file = app.vault.getAbstractFileByPath(templatePath);
  if (!(file instanceof import_obsidian7.TFile)) return "";
  try {
    const content = await app.vault.read(file);
    return extractBody(content);
  } catch (e) {
    return "";
  }
}
async function createNewCourrier(app, host, input) {
  var _a, _b, _c, _d, _e, _f;
  try {
    const templateKey = input.templateKey in TEMPLATES ? input.templateKey : "administratif";
    const template = TEMPLATES[templateKey];
    let ref = input.ref.trim();
    if (!ref && template.fields.includes("ref")) {
      ref = await nextChronoRef(host);
    }
    const today = (/* @__PURE__ */ new Date()).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    let folderPath = input.folderPath;
    let packageFolderPath;
    if ((_a = input.submissionProjectName) == null ? void 0 : _a.trim()) {
      if (!folderPath) {
        return { success: false, message: "Dossier Edition introuvable \u2014 aucune soumission n'a \xE9t\xE9 cr\xE9\xE9e." };
      }
      const recipientName = ((_b = input.submissionRecipientName) == null ? void 0 : _b.trim()) || input.destinataire.split("\n").map((line) => line.trim()).find(Boolean) || "";
      if (!recipientName) {
        return { success: false, message: "Destinataire obligatoire \u2014 aucun dossier de soumission n'a \xE9t\xE9 cr\xE9\xE9." };
      }
      await ensureFolder(app, folderPath);
      const exactFolder = `${folderPath}/${submissionFolderName(input.submissionProjectName.trim(), recipientName)}`;
      const existing = app.vault.getAbstractFileByPath(exactFolder);
      if (existing && !input.forceNewSubmission) {
        return {
          success: false,
          message: "Une soumission existe d\xE9j\xE0 pour ce projet et ce destinataire.",
          existingPath: `${exactFolder}/Lettre.md`
        };
      }
      const submissionFolder = existing ? resolveFolderPath(app, folderPath, submissionFolderName(input.submissionProjectName.trim(), recipientName)) : exactFolder;
      await ensureFolder(app, submissionFolder);
      folderPath = submissionFolder;
      packageFolderPath = `${submissionFolder}/Dossier \xE0 envoyer`;
      await ensureFolder(app, packageFolderPath);
    }
    await ensureFolder(app, folderPath);
    const baseName = input.submissionProjectName ? "Lettre" : input.title.trim() || input.objet.trim() || input.destinataire.trim() || `Courrier-${Date.now()}`;
    const path = resolveExportPath(app, folderPath, baseName, "md");
    const copiedPieceJointes = packageFolderPath ? await copyPieceJointes(app, packageFolderPath, null, (_c = input.pieceJointes) != null ? _c : [], input.exportEditorialDocumentDocx) : await copyPieceJointes(app, folderPath, baseName, (_d = input.pieceJointes) != null ? _d : []);
    if (packageFolderPath && input.exportManuscritDocx) {
      const manuscriptPath = await input.exportManuscritDocx(packageFolderPath, `Manuscrit - ${input.submissionProjectName}`);
      if (manuscriptPath && !copiedPieceJointes.includes(manuscriptPath)) copiedPieceJointes.unshift(manuscriptPath);
    }
    const fm = {
      modele: templateKey,
      id: `crr-${Date.now()}`,
      date: input.date.trim() || today,
      objet: input.objet.trim(),
      suivi: { statut: "Brouillon", ...input.dateRelance ? { date_relance: input.dateRelance } : {} },
      created: nowIso,
      updated: nowIso
    };
    if (ref) fm.ref = ref;
    if (input.expediteur.trim()) fm.expediteur = input.expediteur.trim();
    if (input.destinataire.trim()) fm.destinataire = input.destinataire.trim();
    if (copiedPieceJointes.length > 0) fm.pj = copiedPieceJointes;
    if (packageFolderPath) fm.dossier_a_envoyer = packageFolderPath;
    if (input.submissionProjectName) fm.projet = input.submissionProjectName.trim();
    if (input.submissionProjectName) {
      fm.destinataire_nom = ((_e = input.submissionRecipientName) == null ? void 0 : _e.trim()) || input.destinataire.split("\n").map((line) => line.trim()).find(Boolean) || "";
    }
    if (input.modelOrigin) fm.modele_origine = input.modelOrigin;
    const yaml = (0, import_obsidian7.stringifyYaml)(fm);
    const templateBody = input.templatePath ? await resolveTemplateBody(app, input.templatePath) : (_f = input.initialBody) != null ? _f : "";
    const content = `---
${yaml}---

${templateBody}`;
    const file = await app.vault.create(path, content);
    return { success: true, file, ref };
  } catch (err) {
    console.error(err);
    const message = `Erreur de cr\xE9ation du courrier : ${err instanceof Error ? err.message : String(err)}`;
    return { success: false, message };
  }
}

// src/services/contacts.ts
var import_obsidian8 = require("obsidian");
async function ensureContactsFolder(app, settings) {
  const path = settings.contactsFolder;
  if (!app.vault.getAbstractFileByPath(path)) {
    await app.vault.createFolder(path);
  }
}
function getContactsFromFolder(app, settings) {
  const folder = app.vault.getAbstractFileByPath(settings.contactsFolder);
  const contacts = [];
  if (folder instanceof import_obsidian8.TFolder) {
    for (const file of folder.children) {
      if (file instanceof import_obsidian8.TFile && file.extension === "md") {
        const cache = app.metadataCache.getFileCache(file);
        if (cache && cache.frontmatter) {
          contacts.push({ ...cache.frontmatter, _filePath: file.path });
        }
      }
    }
  }
  return contacts;
}
async function saveContactToFile(app, settings, contact) {
  const pathFolder = settings.contactsFolder;
  if (!app.vault.getAbstractFileByPath(pathFolder)) {
    await app.vault.createFolder(pathFolder);
  }
  const nomValue = typeof contact.nom === "string" ? contact.nom : "";
  const safeName = (nomValue || "Nouveau contact").replace(/[\\/:*?"<>|]/g, "-").trim();
  let fileName = `${safeName}.md`;
  let path = `${pathFolder}/${fileName}`;
  let counter = 1;
  while (app.vault.getAbstractFileByPath(path)) {
    fileName = `${safeName}-${counter}.md`;
    path = `${pathFolder}/${fileName}`;
    counter++;
  }
  const yaml = (0, import_obsidian8.stringifyYaml)(contact);
  const file = await app.vault.create(path, `---
${yaml}---

`);
  new import_obsidian8.Notice(`Contact enregistr\xE9 dans ${path}`);
  return file;
}
async function updateContactFile(app, file, updated) {
  await app.fileManager.processFrontMatter(file, (fm) => {
    for (const [key, value] of Object.entries(updated)) {
      if (key === "_filePath") continue;
      fm[key] = value;
    }
  });
  new import_obsidian8.Notice("Contact mis \xE0 jour.");
}
async function deleteContactFile(app, file) {
  await app.fileManager.trashFile(file);
  new import_obsidian8.Notice("Contact supprim\xE9.");
}

// src/utils/contact-format.ts
function get(contact, key) {
  return typeof contact[key] === "string" ? contact[key].trim() : "";
}
function buildContactBlock(contact) {
  const lines = [
    [get(contact, "prenom"), get(contact, "nom")].filter(Boolean).join(" "),
    get(contact, "organisation"),
    get(contact, "fonction"),
    get(contact, "adresse"),
    get(contact, "complement_adresse"),
    [get(contact, "code_postal"), get(contact, "ville")].filter(Boolean).join(" "),
    get(contact, "pays")
  ];
  return lines.filter((line) => line.trim() !== "").join("\n");
}
function contactLabel(contact) {
  const nom = typeof contact.nom === "string" ? contact.nom : "";
  const organisation = typeof contact.organisation === "string" ? contact.organisation : "";
  return organisation ? `${nom || "\u2014"} \u2014 ${organisation}` : nom || "\u2014";
}
function submissionRecipientLabel(contact) {
  const organisation = get(contact, "organisation");
  if (organisation) return organisation;
  return [get(contact, "prenom"), get(contact, "nom")].filter(Boolean).join(" ");
}

// src/modals/new-courrier-modal.ts
var ExistingSubmissionModal = class extends import_obsidian9.Modal {
  constructor(app, existingPath, onCreateNew) {
    super(app);
    this.existingPath = existingPath;
    this.onCreateNew = onCreateNew;
  }
  onOpen() {
    this.contentEl.createEl("h3", { text: "Soumission d\xE9j\xE0 existante" });
    this.contentEl.createEl("p", { text: "Une soumission existe d\xE9j\xE0 pour ce projet et ce destinataire." });
    new import_obsidian9.Setting(this.contentEl).addButton((button) => button.setButtonText("Annuler").onClick(() => this.close())).addButton((button) => button.setButtonText("Ouvrir l\u2019existante").setCta().onClick(() => {
      const file = this.app.vault.getAbstractFileByPath(this.existingPath);
      if (file instanceof import_obsidian9.TFile) void this.app.workspace.getLeaf(false).openFile(file);
      else new import_obsidian9.Notice("La lettre existante est introuvable.");
      this.close();
    })).addButton((button) => button.setButtonText("Cr\xE9er une nouvelle").onClick(() => {
      this.close();
      this.onCreateNew();
    }));
  }
};
var NewCourrierModal = class extends import_obsidian9.Modal {
  constructor(app, host, prefill = {}) {
    var _a, _b, _c, _d;
    super(app);
    this.destinataire = "";
    this.ref = "";
    this.templatePath = "";
    this.submissionRecipientName = "";
    this.dateRelance = "";
    this.modelOriginEl = null;
    this.errorEl = null;
    this.warningEl = null;
    this.expediteurControl = null;
    this.destinataireControl = null;
    this.host = host;
    this.templateKey = (_a = prefill.templateKey) != null ? _a : "administratif";
    this.title = (_b = prefill.title) != null ? _b : "";
    this.objet = (_c = prefill.objet) != null ? _c : "";
    this.initialBody = prefill.initialBody;
    this.pieceJointes = prefill.pieceJointes;
    this.submissionProjectName = prefill.submissionProjectName;
    this.modelOrigin = prefill.modelOrigin;
    this.exportManuscritDocx = prefill.exportManuscritDocx;
    this.exportEditorialDocumentDocx = prefill.exportEditorialDocumentDocx;
    this.expediteur = buildExpediteurBlock(host.settings);
    this.date = (/* @__PURE__ */ new Date()).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const activeFile = app.workspace.getActiveFile();
    this.folderPath = prefill.folderPath || ((_d = activeFile == null ? void 0 : activeFile.parent) == null ? void 0 : _d.path) || "";
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("courrier-modal");
    contentEl.createEl("h3", { text: "Nouveau courrier", cls: "courrier-modal-title" });
    if (this.modelOrigin) {
      this.modelOriginEl = contentEl.createDiv({ cls: "courrier-modal-model-origin", text: this.modelOrigin });
    }
    new import_obsidian9.Setting(contentEl).setName("Type de courrier").addDropdown((dd) => {
      for (const key of Object.keys(TEMPLATES)) dd.addOption(key, TEMPLATES[key].label);
      dd.setValue(this.templateKey);
      dd.onChange((value) => {
        this.templateKey = value;
        this.updateWarning();
      });
    });
    new import_obsidian9.Setting(contentEl).setName("Titre ou nom du fichier").addText((text) => {
      text.setPlaceholder("D\xE9duit de l'objet ou du destinataire si laiss\xE9 vide");
      text.setValue(this.title);
      text.onChange((value) => {
        this.title = value;
      });
    });
    new import_obsidian9.Setting(contentEl).setName("Exp\xE9diteur").addTextArea((text) => {
      this.expediteurControl = text;
      text.setValue(this.expediteur);
      text.onChange((value) => {
        this.expediteur = value;
      });
    });
    const contacts = getContactsFromFolder(this.app, this.host.settings);
    if (contacts.length > 0) {
      new import_obsidian9.Setting(contentEl).setName("Contact exp\xE9diteur (facultatif)").addDropdown((dd) => {
        dd.addOption("", "\u2014 aucun \u2014");
        for (const contact of contacts) {
          if (typeof contact._filePath === "string") dd.addOption(contact._filePath, contactLabel(contact));
        }
        dd.onChange((path) => {
          var _a;
          const chosen = contacts.find((c) => c._filePath === path);
          if (!chosen) return;
          const value = buildContactBlock(chosen);
          this.expediteur = value;
          (_a = this.expediteurControl) == null ? void 0 : _a.setValue(value);
        });
      });
    }
    new import_obsidian9.Setting(contentEl).setName("Destinataire").addTextArea((text) => {
      this.destinataireControl = text;
      text.onChange((value) => {
        this.destinataire = value;
        this.submissionRecipientName = "";
      });
    });
    if (contacts.length > 0) {
      new import_obsidian9.Setting(contentEl).setName("Contact destinataire (facultatif)").addDropdown((dd) => {
        dd.addOption("", "\u2014 aucun \u2014");
        for (const contact of contacts) {
          if (typeof contact._filePath === "string") dd.addOption(contact._filePath, contactLabel(contact));
        }
        dd.onChange((path) => {
          var _a;
          const chosen = contacts.find((c) => c._filePath === path);
          if (!chosen) return;
          const value = buildContactBlock(chosen);
          this.destinataire = value;
          this.submissionRecipientName = submissionRecipientLabel(chosen);
          (_a = this.destinataireControl) == null ? void 0 : _a.setValue(value);
        });
      });
    }
    new import_obsidian9.Setting(contentEl).setName("Objet").addText((text) => {
      text.setValue(this.objet);
      text.onChange((value) => {
        this.objet = value;
        this.updateWarning();
      });
    });
    new import_obsidian9.Setting(contentEl).setName("Date").addText((text) => {
      text.setValue(this.date);
      text.onChange((value) => {
        this.date = value;
      });
    });
    new import_obsidian9.Setting(contentEl).setName("R\xE9f\xE9rence (facultatif)").addText((text) => {
      text.setPlaceholder("G\xE9n\xE9r\xE9e automatiquement si laiss\xE9e vide");
      text.onChange((value) => {
        this.ref = value;
      });
    });
    new import_obsidian9.Setting(contentEl).setName("Dossier de destination").addText((text) => {
      text.setValue(this.folderPath);
      text.onChange((value) => {
        this.folderPath = value;
      });
    });
    const templates = getTextTemplates(this.app, this.host.settings);
    if (templates.length > 0) {
      new import_obsidian9.Setting(contentEl).setName("Mod\xE8le de texte (facultatif)").addDropdown((dd) => {
        dd.addOption("", "\u2014 aucun \u2014");
        for (const entry of templates) dd.addOption(entry.path, entry.displayName);
        dd.onChange((value) => {
          var _a;
          this.templatePath = value;
          const selected = templates.find((entry) => entry.path === value);
          this.modelOrigin = selected ? `Mod\xE8le Courrier : ${selected.displayName}` : "Aucun mod\xE8le \u2014 lettre vide";
          if (!selected) this.initialBody = void 0;
          (_a = this.modelOriginEl) == null ? void 0 : _a.setText(this.modelOrigin);
        });
      });
    }
    if (this.submissionProjectName) {
      new import_obsidian9.Setting(contentEl).setName("Date de relance (facultative)").addText((text) => {
        text.inputEl.type = "date";
        text.onChange((value) => {
          this.dateRelance = value;
        });
      });
    }
    this.warningEl = contentEl.createDiv({ cls: "courrier-modal-warning" });
    this.updateWarning();
    this.errorEl = contentEl.createDiv({ cls: "courrier-modal-error" });
    new import_obsidian9.Setting(contentEl).addButton((btn) => btn.setButtonText("Annuler").onClick(() => this.close())).addButton((btn) => btn.setButtonText("Cr\xE9er").setCta().onClick(() => this.submit()));
  }
  /** Champs requis (`FIELD_META[key].required`) du gabarit sélectionné qui
   * ne seront pas renseignés par cette modale — soit parce que le champ
   * est resté vide (`objet`), soit parce que cette modale ne le collecte
   * pas du tout (ex. `a`, propre au gabarit note, non repris ici — hors
   * périmètre de ce lot, voir RECONSTRUCTION_PLAN.md). */
  computeMissingRequiredFields() {
    var _a;
    const collected = { objet: this.objet };
    const missing = [];
    for (const key of TEMPLATES[this.templateKey].fields) {
      const meta = FIELD_META[key];
      if (!(meta == null ? void 0 : meta.required)) continue;
      if (!((_a = collected[key]) != null ? _a : "").trim()) missing.push(meta.label);
    }
    return missing;
  }
  updateWarning() {
    if (!this.warningEl) return;
    const missing = this.computeMissingRequiredFields();
    this.warningEl.setText(missing.length > 0 ? `Ce courrier sera cr\xE9\xE9 incomplet \u2014 champ(s) requis manquant(s) : ${missing.join(", ")}.` : "");
  }
  async submit(forceNewSubmission = false) {
    var _a, _b;
    (_a = this.errorEl) == null ? void 0 : _a.setText("");
    const result = await createNewCourrier(this.app, this.host, {
      templateKey: this.templateKey,
      title: this.title,
      expediteur: this.expediteur,
      destinataire: this.destinataire,
      objet: this.objet,
      date: this.date,
      ref: this.ref,
      folderPath: this.folderPath,
      templatePath: this.templatePath,
      initialBody: this.initialBody,
      pieceJointes: this.pieceJointes,
      submissionProjectName: this.submissionProjectName,
      submissionRecipientName: this.submissionRecipientName,
      forceNewSubmission,
      modelOrigin: this.modelOrigin,
      dateRelance: this.dateRelance,
      exportManuscritDocx: this.exportManuscritDocx,
      exportEditorialDocumentDocx: this.exportEditorialDocumentDocx
    });
    if (!result.success) {
      if (result.existingPath) {
        new ExistingSubmissionModal(this.app, result.existingPath, () => {
          void this.submit(true);
        }).open();
        return;
      }
      new import_obsidian9.Notice(result.message);
      (_b = this.errorEl) == null ? void 0 : _b.setText(result.message);
      return;
    }
    await this.app.workspace.getLeaf(false).openFile(result.file);
    new import_obsidian9.Notice(`Nouveau courrier cr\xE9\xE9${result.ref ? ` \u2014 R\xE9f. ${result.ref}` : ""}`);
    this.close();
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/modals/edit-courrier-info-modal.ts
var import_obsidian10 = require("obsidian");
function asString2(value) {
  return typeof value === "string" ? value : "";
}
var EditCourrierInfoModal = class extends import_obsidian10.Modal {
  constructor(app, file, fm) {
    super(app);
    this.file = file;
    this.expediteur = asString2(fm.expediteur);
    this.destinataire = asString2(fm.destinataire);
    this.lieu = asString2(fm.lieu);
    this.signature = asString2(fm.signature);
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("courrier-modal");
    contentEl.createEl("h3", { text: "Modifier les informations", cls: "courrier-modal-title" });
    new import_obsidian10.Setting(contentEl).setName("Exp\xE9diteur").addTextArea((text) => {
      text.setValue(this.expediteur);
      text.onChange((value) => {
        this.expediteur = value;
      });
    });
    new import_obsidian10.Setting(contentEl).setName("Destinataire").addTextArea((text) => {
      text.setValue(this.destinataire);
      text.onChange((value) => {
        this.destinataire = value;
      });
    });
    new import_obsidian10.Setting(contentEl).setName("Lieu d'envoi").addText((text) => {
      text.setValue(this.lieu);
      text.onChange((value) => {
        this.lieu = value;
      });
    });
    new import_obsidian10.Setting(contentEl).setName("Signature").addTextArea((text) => {
      text.setValue(this.signature);
      text.onChange((value) => {
        this.signature = value;
      });
    });
    new import_obsidian10.Setting(contentEl).addButton((btn) => btn.setButtonText("Annuler").onClick(() => this.close())).addButton((btn) => btn.setButtonText("Enregistrer").setCta().onClick(() => this.submit()));
  }
  async submit() {
    await this.save();
    this.close();
  }
  /** Écrit les 4 champs — appelable directement depuis les tests, même
   * convention que le reste du plugin (le clic réel encapsule une promesse
   * qui ne peut plus être attendue une fois branchée sur un événement DOM). */
  async save() {
    await updateField(this.app, this.file, "expediteur", this.expediteur);
    await updateField(this.app, this.file, "destinataire", this.destinataire);
    await updateField(this.app, this.file, "lieu", this.lieu);
    await updateField(this.app, this.file, "signature", this.signature);
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/views/courrier-summary.ts
function asString3(value) {
  return typeof value === "string" ? value : "";
}
function buildCourrierSummary(fm) {
  const template = TEMPLATES[isKnownTemplateKey(fm.modele) ? fm.modele : "administratif"];
  const destinataire = asString3(fm.destinataire).split("\n")[0] || "";
  const statutRaw = getSuiviField(fm, "statut");
  const statut = typeof statutRaw === "string" && statutRaw ? statutRaw : "Brouillon";
  const relanceRaw = getSuiviField(fm, "date_relance");
  const relance = typeof relanceRaw === "string" ? relanceRaw : "";
  const dateEnvoiRaw = getSuiviField(fm, "date_envoi");
  return {
    templateLabel: template.label,
    destinataire,
    objet: asString3(fm.objet),
    ref: asString3(fm.ref),
    date: asString3(fm.date),
    statut,
    relance,
    dateEnvoi: typeof dateEnvoiRaw === "string" ? dateEnvoiRaw : "",
    modelOrigin: asString3(fm.modele_origine) || "Origine du mod\xE8le non renseign\xE9e",
    missingFields: validateBeforeExport(fm, template)
  };
}

// src/views/contact-search-field.ts
var import_obsidian12 = require("obsidian");

// src/modals/contact-modal.ts
var import_obsidian11 = require("obsidian");
var ContactModal = class extends import_obsidian11.Modal {
  constructor(app, contact, onSave) {
    super(app);
    this.contact = { ...contact != null ? contact : {} };
    this.onSave = onSave;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("courrier-modal");
    contentEl.createEl("h3", { text: this.contact._filePath ? "Modifier le contact" : "Nouveau contact", cls: "courrier-modal-title" });
    for (const field of CONTACT_FIELDS) {
      new import_obsidian11.Setting(contentEl).setName(field.label).addText((text) => {
        const current = this.contact[field.key];
        text.setValue(typeof current === "string" ? current : "");
        text.onChange((value) => {
          this.contact[field.key] = value;
        });
      });
    }
    new import_obsidian11.Setting(contentEl).addButton((btn) => btn.setButtonText("Annuler").onClick(() => this.close())).addButton((btn) => btn.setButtonText("Enregistrer").setCta().onClick(() => this.submit()));
  }
  async submit() {
    const trimmed = { ...this.contact };
    for (const field of CONTACT_FIELDS) {
      const value = trimmed[field.key];
      if (typeof value === "string") trimmed[field.key] = value.trim();
    }
    await this.onSave(trimmed);
    this.close();
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/views/contact-search-field.ts
var ContactSearchField = class {
  constructor(app, file, settings, fieldKey, fm) {
    this.textarea = null;
    this.resultsEl = null;
    this.updateRowEl = null;
    this.app = app;
    this.file = file;
    this.settings = settings;
    this.fieldKey = fieldKey;
    const linked = getSuiviField(fm, `${fieldKey}_linked_path`);
    this.linkedPath = typeof linked === "string" ? linked : "";
  }
  render(container, value) {
    const searchRow = container.createDiv({ cls: "courrier-panel-contact-search-row" });
    const search = searchRow.createEl("input", { cls: "courrier-panel-contact-search", attr: { type: "text", placeholder: "Rechercher un contact\u2026" } });
    search.addEventListener("input", () => this.renderResults(search.value));
    this.actionButton(searchRow, "courrier-panel-btn-small", "Nouveau contact", () => this.openCreateContactModal());
    this.resultsEl = container.createDiv({ cls: "courrier-panel-contact-results" });
    const textarea = container.createEl("textarea", { cls: "courrier-panel-field-textarea", attr: { rows: 3 } });
    textarea.value = value;
    textarea.addEventListener("blur", () => {
      this.saveField(textarea.value).catch((err) => console.error(err));
    });
    this.textarea = textarea;
    this.updateRowEl = container.createDiv({ cls: "courrier-panel-contact-update-row" });
    this.renderUpdateButton();
  }
  renderUpdateButton() {
    if (!this.updateRowEl) return;
    this.updateRowEl.empty();
    if (!this.linkedPath) return;
    this.actionButton(this.updateRowEl, "courrier-panel-btn-small", "Mettre \xE0 jour le contact li\xE9", () => this.openUpdateLinkedContactModal());
  }
  renderResults(query) {
    if (!this.resultsEl) return;
    this.resultsEl.empty();
    if (!query.trim()) return;
    for (const contact of this.filterContacts(query)) {
      const item = this.resultsEl.createDiv({ cls: "courrier-panel-contact-result" });
      item.setText(contactLabel(contact));
      item.addEventListener("click", () => {
        this.pickContact(contact).catch((err) => console.error(err));
      });
    }
  }
  /** Filtre les contacts sur n'importe quelle valeur de la fiche —
   * extraite en méthode pure (pas de DOM) pour rester testable
   * directement, même règle de correspondance que le carnet d'adresses
   * (Lot 12) et l'original (6 résultats maximum). */
  filterContacts(query) {
    const q = query.toLowerCase();
    const contacts = getContactsFromFolder(this.app, this.settings);
    return contacts.filter((contact) => Object.entries(contact).some(([key, val]) => key !== "_filePath" && typeof val === "string" && val.toLowerCase().includes(q))).slice(0, 6);
  }
  /** Remplit le champ à partir d'un contact choisi dans les résultats, et
   * enregistre le lien vers ce contact (pour le bouton "Mettre à jour").
   * Contrairement à la modale de création (Lot 12), un courrier existant
   * peut porter ce lien : il ne sert qu'à proposer une mise à jour
   * explicite plus tard, jamais à re-synchroniser quoi que ce soit tout
   * seul — si le contact disparaît, le champ (déjà une copie de texte)
   * reste intact. */
  async pickContact(contact) {
    var _a;
    const value = buildContactBlock(contact);
    if (this.textarea) this.textarea.value = value;
    await updateField(this.app, this.file, this.fieldKey, value);
    if (typeof contact._filePath === "string") {
      await setSuiviField(this.app, this.file, `${this.fieldKey}_linked_path`, contact._filePath);
      this.linkedPath = contact._filePath;
      this.renderUpdateButton();
    }
    (_a = this.resultsEl) == null ? void 0 : _a.empty();
  }
  /** Écriture directe du champ (saisie libre, hors sélection de contact)
   * — si le champ est vidé, le lien vers un éventuel contact est retiré
   * (il n'a plus de sens une fois le texte effacé), même règle que
   * l'original. */
  async saveField(value) {
    await updateField(this.app, this.file, this.fieldKey, value);
    if (!value.trim() && this.linkedPath) {
      await setSuiviField(this.app, this.file, `${this.fieldKey}_linked_path`, "");
      this.linkedPath = "";
      this.renderUpdateButton();
    }
  }
  openCreateContactModal() {
    new ContactModal(this.app, null, (created) => this.createContact(created)).open();
  }
  /** Action explicite "Nouveau contact" — n'importe pas le champ du
   * courrier dans le contact créé (contrairement à un "enregistrer sous",
   * ce serait surprenant) : une fiche vierge, comme l'original. */
  async createContact(contact) {
    await saveContactToFile(this.app, this.settings, contact);
  }
  openUpdateLinkedContactModal() {
    var _a;
    if (!this.linkedPath) return;
    const contactFile = this.app.vault.getAbstractFileByPath(this.linkedPath);
    if (!(contactFile instanceof import_obsidian12.TFile)) return;
    const cache = this.app.metadataCache.getFileCache(contactFile);
    const current = { ...(_a = cache == null ? void 0 : cache.frontmatter) != null ? _a : {}, _filePath: this.linkedPath };
    new ContactModal(this.app, current, (updated) => this.updateLinkedContact(contactFile, updated)).open();
  }
  /** Action explicite "Mettre à jour le contact lié" — ouvre la fiche du
   * contact déjà lié dans `ContactModal` pour une édition confirmée par
   * l'utilisatrice, plutôt que de reconstruire ses champs en éclatant le
   * texte du courrier à l'aveugle (ce que faisait l'original, avec des
   * pertes possibles — voir AUDIT-FIDELITE.md). */
  async updateLinkedContact(contactFile, updated) {
    await updateContactFile(this.app, contactFile, updated);
  }
  actionButton(container, cls, label, onClick) {
    const btn = container.createEl("button", { cls, text: label });
    btn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      const result = onClick();
      if (result instanceof Promise) result.catch((err) => console.error(err));
    });
    return btn;
  }
};

// src/services/courrier-body.ts
async function insertFormuleAppel(app, file, formule) {
  await app.vault.process(file, (data) => {
    const match = /^---\r?\n[\s\S]*?\r?\n---\r?\n*/.exec(data);
    if (match) return data.replace(match[0], `${match[0].replace(/\n*$/, "\n")}${formule}

`);
    return `${formule}

${data}`;
  });
}
async function insertFormulePolitesse(app, file, formule) {
  await app.vault.append(file, `

${formule}`);
}

// src/services/courrier-suivi.ts
var import_obsidian13 = require("obsidian");
async function readFrontmatterForSuivi(app, file) {
  const cache = app.metadataCache.getFileCache(file);
  if (cache && cache.frontmatter) return cache.frontmatter;
  const rawContent = await app.vault.read(file);
  return extractFrontmatter(rawContent);
}
async function applySuiviValue(app, file, key, value) {
  try {
    const fm = await readFrontmatterForSuivi(app, file);
    if (typeof fm.modele !== "string") {
      return { success: false, message: "Ce fichier n'est pas reconnu comme un courrier (aucun champ \xAB modele \xBB)." };
    }
    const current = getSuiviField(fm, key);
    const currentStr = typeof current === "string" ? current : "";
    if (currentStr === value) {
      return { success: true, changed: false };
    }
    await setSuiviField(app, file, key, value);
    return { success: true, changed: true };
  } catch (err) {
    console.error(err);
    return { success: false, message: `Erreur de mise \xE0 jour du suivi : ${err instanceof Error ? err.message : String(err)}` };
  }
}
async function updateStatut(app, file, statut) {
  const result = await applySuiviValue(app, file, "statut", statut);
  if (result.success) {
    new import_obsidian13.Notice(result.changed ? `Statut mis \xE0 jour : ${statut}` : `Le statut est d\xE9j\xE0 \xAB ${statut} \xBB.`);
  } else {
    new import_obsidian13.Notice(result.message);
  }
  return result;
}
async function setRelance(app, file, date) {
  const result = await applySuiviValue(app, file, "date_relance", date);
  if (result.success) {
    new import_obsidian13.Notice(result.changed ? `Relance d\xE9finie au ${date}.` : "Cette date de relance est d\xE9j\xE0 celle enregistr\xE9e.");
  } else {
    new import_obsidian13.Notice(result.message);
  }
  return result;
}
async function clearRelance(app, file) {
  const result = await applySuiviValue(app, file, "date_relance", "");
  if (result.success) {
    new import_obsidian13.Notice(result.changed ? "Relance supprim\xE9e." : "Aucune relance \xE0 supprimer.");
  } else {
    new import_obsidian13.Notice(result.message);
  }
  return result;
}

// src/views/courrier-panel-view.ts
function asString4(value) {
  return typeof value === "string" ? value : "";
}
var VIEW_TYPE_COURRIER_PANEL = "courrier-panel-view";
var MarkSubmissionSentModal = class extends import_obsidian14.Modal {
  constructor(app, currentRelance, onConfirm) {
    super(app);
    this.onConfirm = onConfirm;
    this.dateEnvoi = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    this.dateRelance = currentRelance;
  }
  onOpen() {
    this.contentEl.createEl("h3", { text: "Marquer la soumission comme envoy\xE9e" });
    new import_obsidian14.Setting(this.contentEl).setName("Date d\u2019envoi").addText((text) => {
      text.inputEl.type = "date";
      text.setValue(this.dateEnvoi).onChange((value) => {
        this.dateEnvoi = value;
      });
    });
    new import_obsidian14.Setting(this.contentEl).setName("Date de relance (facultative)").addText((text) => {
      text.inputEl.type = "date";
      text.setValue(this.dateRelance).onChange((value) => {
        this.dateRelance = value;
      });
    });
    new import_obsidian14.Setting(this.contentEl).addButton((button) => button.setButtonText("Annuler").onClick(() => this.close())).addButton((button) => button.setButtonText("Confirmer l\u2019envoi").setCta().onClick(() => {
      if (!this.dateEnvoi) {
        new import_obsidian14.Notice("La date d\u2019envoi est obligatoire.");
        return;
      }
      void this.onConfirm(this.dateEnvoi, this.dateRelance);
      this.close();
    }));
  }
};
var CourrierPanelView = class extends import_obsidian14.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.currentFile = null;
    this.expediteurField = null;
    this.destinataireField = null;
    this.plugin = plugin;
  }
  getViewType() {
    return VIEW_TYPE_COURRIER_PANEL;
  }
  getDisplayText() {
    return "Courrier";
  }
  getIcon() {
    return "mail";
  }
  async onOpen() {
    this.registerEvent(this.app.workspace.on("file-open", () => this.render()));
    this.registerEvent(this.app.metadataCache.on("changed", () => this.render()));
    await this.render();
  }
  async render() {
    const container = this.contentEl;
    container.empty();
    container.addClass("courrier-panel");
    const globalActions = container.createDiv({ cls: "courrier-panel-global-actions" });
    this.actionButton(globalActions, "courrier-panel-btn mod-cta", "Nouveau courrier", () => this.openNewCourrierModal());
    const file = this.app.workspace.getActiveFile();
    this.currentFile = file && file.extension === "md" ? file : null;
    if (!this.currentFile) {
      this.renderEmptyState(container);
      return;
    }
    const fm = await this.readFrontmatter(this.app, this.currentFile);
    if (!isKnownTemplateKey(fm.modele)) {
      this.currentFile = null;
      container.createDiv({ cls: "courrier-panel-empty" }).setText("Ce fichier n'est pas un courrier (aucun mod\xE8le reconnu dans sa frontmatter).");
      return;
    }
    const summary = buildCourrierSummary(fm);
    this.renderSummary(container, summary, fm);
  }
  async readFrontmatter(app, file) {
    const cache = app.metadataCache.getFileCache(file);
    if (cache && cache.frontmatter) return cache.frontmatter;
    const rawContent = await app.vault.read(file);
    return extractFrontmatter(rawContent);
  }
  renderEmptyState(container) {
    container.createDiv({ cls: "courrier-panel-empty" }).setText("Ouvrez un courrier Markdown pour afficher son r\xE9sum\xE9.");
  }
  /** Formulaire en sections — Document / Expéditeur / Destinataire / Suivi
   * / Actions (Lot 13), enrichi au Lot 14A de la recherche de contact
   * (`ContactSearchField`), du lieu d'envoi et de la signature (avec repli
   * sur les réglages, voir AUDIT-FIDELITE.md), et des formules d'appel/
   * politesse (`FORMULES_APPEL`/`FORMULES_POLITESSE`, portées au Lot 1
   * mais jamais utilisées avant ce lot). */
  renderSummary(container, summary, fm) {
    const file = this.currentFile;
    if (!file) return;
    const toolbar = container.createDiv({ cls: "courrier-panel-toolbar" });
    this.actionButton(toolbar, "courrier-panel-btn", "Ouvrir le courrier", () => this.openCurrentFile());
    this.actionButton(toolbar, "courrier-panel-btn", "Actualiser", () => this.render());
    this.renderSection(container, "Document", (body) => {
      this.summaryRow(body, "Type", summary.templateLabel);
      this.summaryRow(body, "Objet", summary.objet || "\u2014");
      this.summaryRow(body, "R\xE9f\xE9rence", summary.ref || "\u2014");
      this.summaryRow(body, "Date", summary.date || "\u2014");
      this.summaryRow(body, "Mod\xE8le Courrier", summary.modelOrigin);
      this.renderFormulesRow(body, file);
    });
    this.renderSection(container, "Exp\xE9diteur", (body) => {
      this.expediteurField = new ContactSearchField(this.app, file, this.plugin.settings, "expediteur", fm);
      this.expediteurField.render(body, asString4(fm.expediteur));
      this.renderTextField(body, "Lieu d'envoi", "lieu", asString4(fm.lieu) || this.plugin.settings.expediteurLieuSignature);
      this.renderEditableField(body, "Signature", "signature", asString4(fm.signature), 2);
    });
    this.renderSection(container, "Destinataire", (body) => {
      this.destinataireField = new ContactSearchField(this.app, file, this.plugin.settings, "destinataire", fm);
      this.destinataireField.render(body, asString4(fm.destinataire));
    });
    this.renderSection(container, "Pi\xE8ces jointes", (body) => {
      this.renderPieceJointes(body, file, fm, summary.statut);
    });
    this.renderSection(container, "Suivi", (body) => {
      this.renderStatutRow(body, summary.statut);
      this.renderRelanceSection(body, summary.relance);
    });
    if (summary.missingFields.length > 0) {
      container.createDiv({ cls: "courrier-panel-missing" }).setText(`Champs requis manquants : ${summary.missingFields.join(", ")}`);
    }
    this.renderSection(container, "Actions", (body) => {
      this.actionButton(body, "courrier-panel-btn", "Modifier les informations", () => this.openEditInfoModal());
      this.actionButton(body, "courrier-panel-btn mod-cta", "Exporter en DOCX", () => this.exportDocx());
      this.actionButton(body, "courrier-panel-btn", "Imprimer / enregistrer en PDF", () => this.printPdf());
      if (summary.statut !== "Envoy\xE9") {
        this.actionButton(body, "courrier-panel-btn", "Marquer comme envoy\xE9", () => {
          new MarkSubmissionSentModal(this.app, summary.relance, (dateEnvoi, dateRelance) => this.applyMarkAsSent(file, fm, { dateEnvoi, dateRelance })).open();
        });
      }
    });
  }
  /** Pièces jointes prévues (Lot 14C) — `fm.pj`, une liste de chemins vault
   * (voir `courrier-submission.ts`). Ajout/retrait restent des actions
   * explicites (bouton, jamais automatique) ; la liste devient en lecture
   * seule une fois le statut "Envoyé" atteint (« figer la liste des pièces
   * jointes », contrainte explicite — pas de nouvelle clé YAML rien que
   * pour ce gel, le statut suffit). */
  renderPieceJointes(container, file, fm, statut) {
    const locked = statut === "Envoy\xE9";
    const items = getPieceJointes(fm);
    if (items.length === 0) {
      container.createDiv({ cls: "courrier-panel-empty" }).setText("Aucune pi\xE8ce jointe pr\xE9vue.");
    } else {
      const list = container.createDiv({ cls: "courrier-panel-pj-list" });
      for (const path of items) {
        const row = list.createDiv({ cls: "courrier-panel-pj-row" });
        const name = row.createSpan({ cls: "courrier-panel-pj-name", text: path.split("/").pop() || path });
        name.setAttr("title", path);
        name.addEventListener("click", () => {
          this.openPieceJointe(path).catch((err) => console.error(err));
        });
        if (!locked) {
          this.actionButton(row, "courrier-panel-btn-small", "Retirer", () => this.applyRemovePieceJointe(file, path));
        }
      }
    }
    if (locked) {
      container.createDiv({ cls: "courrier-panel-pj-locked" }).setText("Liste fig\xE9e \u2014 cette soumission a d\xE9j\xE0 \xE9t\xE9 marqu\xE9e comme envoy\xE9e.");
      return;
    }
    const addRow = container.createDiv({ cls: "courrier-panel-pj-add-row" });
    const input = addRow.createEl("input", { cls: "courrier-panel-field-input", attr: { type: "text", placeholder: "Chemin du fichier \xE0 joindre" } });
    this.actionButton(addRow, "courrier-panel-btn-small", "Ajouter", () => this.applyAddPieceJointe(file, input.value));
  }
  async openPieceJointe(path) {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof import_obsidian14.TFile) await this.app.workspace.getLeaf(false).openFile(file);
  }
  async applyAddPieceJointe(file, path) {
    if (!path.trim()) return;
    await addPieceJointe(this.app, file, path);
  }
  async applyRemovePieceJointe(file, path) {
    await removePieceJointe(this.app, file, path);
  }
  async applyMarkAsSent(file, fm, dates = {}) {
    const result = await markSubmissionAsSent(this.app, file, fm, dates);
    if (result.success) await this.render();
  }
  renderSection(container, title, buildBody) {
    const section = container.createDiv({ cls: "courrier-panel-section" });
    section.createDiv({ cls: "courrier-panel-section-title", text: title });
    const body = section.createDiv({ cls: "courrier-panel-section-body" });
    buildBody(body);
  }
  /** Champ texte simple (une ligne) éditable — écrit via `updateField`
   * (Lot 2) au `blur`. Utilisé pour le lieu d'envoi. */
  renderTextField(container, label, key, value) {
    container.createDiv({ cls: "courrier-panel-field-label", text: label });
    const input = container.createEl("input", { cls: "courrier-panel-field-input", attr: { type: "text" } });
    input.value = value;
    input.addEventListener("blur", () => {
      this.saveField(key, input.value).catch((err) => console.error(err));
    });
  }
  /** Champ multi-lignes éditable — écrit via `updateField` (Lot 2) au
   * `blur`, jamais à chaque frappe. Le panneau se réactualise déjà tout
   * seul sur `metadataCache.on('changed')` (voir `onOpen`), déclenché par
   * `updateField`/`processFrontMatter` : pas besoin de forcer un second
   * rendu ici, qui ferait perdre le focus en cours de saisie. */
  renderEditableField(container, label, key, value, rows = 3) {
    container.createDiv({ cls: "courrier-panel-field-label", text: label });
    const textarea = container.createEl("textarea", { cls: "courrier-panel-field-textarea", attr: { rows } });
    textarea.value = value;
    textarea.addEventListener("blur", () => {
      this.saveField(key, textarea.value).catch((err) => console.error(err));
    });
  }
  async saveField(key, value) {
    if (!this.currentFile) return;
    await updateField(this.app, this.currentFile, key, value);
  }
  /** Formules d'appel/politesse (Lot 14A) — restaure l'insertion dans le
   * corps de l'original (reference/main.js lignes 465-491) : `FORMULES_APPEL`/
   * `FORMULES_POLITESSE` (portées au Lot 1, jamais utilisées avant ce
   * lot). Deux sélecteurs qui se réinitialisent après chaque insertion —
   * pas un choix persistant, juste une action ponctuelle. */
  renderFormulesRow(container, file) {
    const wrap = container.createDiv({ cls: "courrier-panel-formules" });
    const appelSelect = wrap.createEl("select", { cls: "courrier-panel-formule-select" });
    appelSelect.createEl("option", { value: "", text: "Formule d'appel\u2026" });
    for (const formule of FORMULES_APPEL) appelSelect.createEl("option", { value: formule, text: formule });
    appelSelect.addEventListener("change", () => {
      if (!appelSelect.value) return;
      this.applyFormuleAppel(file, appelSelect.value).then(() => {
        appelSelect.value = "";
      }).catch((err) => console.error(err));
    });
    const politesseSelect = wrap.createEl("select", { cls: "courrier-panel-formule-select" });
    politesseSelect.createEl("option", { value: "", text: "Formule de politesse\u2026" });
    for (const formule of FORMULES_POLITESSE) politesseSelect.createEl("option", { value: formule, text: formule });
    politesseSelect.addEventListener("change", () => {
      if (!politesseSelect.value) return;
      this.applyFormulePolitesse(file, politesseSelect.value).then(() => {
        politesseSelect.value = "";
      }).catch((err) => console.error(err));
    });
  }
  async applyFormuleAppel(file, formule) {
    await insertFormuleAppel(this.app, file, formule);
  }
  async applyFormulePolitesse(file, formule) {
    await insertFormulePolitesse(this.app, file, formule);
  }
  openEditInfoModal() {
    if (!this.currentFile) return;
    const file = this.currentFile;
    this.readFrontmatter(this.app, file).then((fm) => new EditCourrierInfoModal(this.app, file, fm).open()).catch((err) => console.error(err));
  }
  /** `onClick` peut renvoyer une promesse (les actions du panneau sont
   * toutes asynchrones), mais le gestionnaire réellement enregistré auprès
   * de `addEventListener` reste, lui, strictement void — une promesse
   * rejetée y serait une "unhandled rejection" silencieuse, ce que
   * `@typescript-eslint/no-misused-promises` signale à juste titre. Le
   * wrapper ci-dessous capture explicitement tout rejet (`console.error`,
   * même pattern que les orchestrateurs Lots 5/6) au lieu de le laisser
   * filer. Les tests appellent les méthodes privées directement plutôt que
   * de simuler un clic et d'attendre son retour — voir
   * tests/courrier-panel-view.test.js. */
  actionButton(container, cls, label, onClick) {
    const btn = container.createEl("button", { cls, text: label });
    btn.addEventListener("click", () => {
      const result = onClick();
      if (result instanceof Promise) result.catch((err) => console.error(err));
    });
    return btn;
  }
  summaryRow(container, label, value) {
    const row = container.createDiv({ cls: "courrier-panel-row" });
    row.createSpan({ cls: "courrier-panel-label", text: label });
    row.createSpan({ cls: "courrier-panel-value", text: value });
  }
  /** Sélecteur de statut (Lot 10) — remplace la ligne statique "Statut". Le
   * statut actuel est toujours ajouté aux options même s'il ne fait plus
   * partie de `STATUTS` (ancienne valeur conservée dans un courrier
   * existant, ex. "Traité") : on ne force jamais de changement de valeur
   * juste pour afficher le sélecteur. */
  renderStatutRow(container, currentStatut) {
    const row = container.createDiv({ cls: "courrier-panel-row" });
    row.createSpan({ cls: "courrier-panel-label", text: "Statut" });
    const select = row.createEl("select", { cls: "courrier-panel-statut-select" });
    const options = STATUTS.includes(currentStatut) ? STATUTS : [currentStatut, ...STATUTS];
    for (const statut of options) select.createEl("option", { value: statut, text: statut });
    select.value = currentStatut;
    select.addEventListener("change", () => {
      this.changeStatut(select.value).catch((err) => console.error(err));
    });
  }
  async changeStatut(statut) {
    if (!this.currentFile) return;
    const result = await updateStatut(this.app, this.currentFile, statut);
    if (result.success) await this.render();
  }
  /** Bloc relance (Lot 10) — remplace la ligne statique "Prochaine
   * relance". Toujours visible (même sans relance active), avec un bouton
   * "Définir une relance" ; "Supprimer la relance" n'apparaît que si une
   * relance existe déjà (contrainte explicite de ce lot). */
  renderRelanceSection(container, relance) {
    const section = container.createDiv({ cls: "courrier-panel-relance" });
    section.createDiv({ cls: "courrier-panel-label", text: "Prochaine relance" });
    const row = section.createDiv({ cls: "courrier-panel-relance-row" });
    row.createSpan({ cls: "courrier-panel-value", text: relance || "Aucune" });
    const dateInput = row.createEl("input", { cls: "courrier-panel-relance-input", attr: { type: "date" } });
    dateInput.value = relance;
    this.actionButton(row, "courrier-panel-btn-small", "D\xE9finir une relance", () => this.applyRelance(dateInput.value));
    if (relance) {
      this.actionButton(row, "courrier-panel-btn-small", "Supprimer la relance", () => this.applyClearRelance());
    }
  }
  async applyRelance(date) {
    if (!this.currentFile || !date) return;
    const result = await setRelance(this.app, this.currentFile, date);
    if (result.success) await this.render();
  }
  async applyClearRelance() {
    if (!this.currentFile) return;
    const result = await clearRelance(this.app, this.currentFile);
    if (result.success) await this.render();
  }
  async openCurrentFile() {
    if (!this.currentFile) return;
    await this.app.workspace.getLeaf(false).openFile(this.currentFile);
  }
  async exportDocx() {
    if (!this.currentFile) return;
    await exportCourrierDocx(this.app, this.plugin.settings, this.currentFile);
  }
  async printPdf() {
    if (!this.currentFile) return;
    await printCourrier(this.app, this.plugin.settings, this.currentFile);
  }
  openNewCourrierModal() {
    new NewCourrierModal(this.app, this.plugin).open();
  }
};
async function activateCourrierPanel(app) {
  const { workspace } = app;
  let leaf = workspace.getLeavesOfType(VIEW_TYPE_COURRIER_PANEL)[0];
  if (!leaf) {
    const rightLeaf = workspace.getRightLeaf(false);
    if (!rightLeaf) return;
    leaf = rightLeaf;
    await leaf.setViewState({ type: VIEW_TYPE_COURRIER_PANEL, active: true });
  }
  await workspace.revealLeaf(leaf);
}

// src/views/courrier-registre-view.ts
var import_obsidian15 = require("obsidian");

// src/services/courrier-index.ts
function asString5(value) {
  return typeof value === "string" ? value : "";
}
function buildCourrierIndex(app, settings) {
  const files = app.vault.getMarkdownFiles();
  const rows = [];
  const modelesFolder = settings.modelesFolder;
  const contactsFolder = settings.contactsFolder;
  for (const file of files) {
    if (modelesFolder && file.path.startsWith(modelesFolder)) continue;
    if (contactsFolder && file.path.startsWith(contactsFolder)) continue;
    const cache = app.metadataCache.getFileCache(file);
    const fm = cache == null ? void 0 : cache.frontmatter;
    if (!fm || !isKnownTemplateKey(fm.modele)) continue;
    const modeleLabel = TEMPLATES[fm.modele].label;
    const statutRaw = getSuiviField(fm, "statut");
    const relanceRaw = getSuiviField(fm, "date_relance");
    const incomplete = validateBeforeExport(fm, TEMPLATES[fm.modele]).length > 0;
    rows.push({
      file,
      modele: fm.modele,
      modeleLabel,
      date: asString5(fm.date),
      destinataire: asString5(fm.destinataire).split("\n")[0] || "",
      objet: asString5(fm.objet),
      statut: typeof statutRaw === "string" && statutRaw || "Brouillon",
      ref: asString5(fm.ref),
      relance: typeof relanceRaw === "string" ? relanceRaw : "",
      incomplete
    });
  }
  return rows;
}
var TERMINAL_STATUTS = /* @__PURE__ */ new Set(["R\xE9pondu", "Class\xE9"]);
function isOverdue(row, today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
  return Boolean(row.relance) && row.relance <= today && !TERMINAL_STATUTS.has(row.statut);
}

// src/views/courrier-registre-view.ts
var VIEW_TYPE_COURRIER_REGISTRE = "courrier-registre-view";
var CourrierRegistreView = class extends import_obsidian15.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.rows = [];
    this.filterText = "";
    this.filterStatut = "";
    this.filterModele = "";
    this.sortKey = "date";
    this.sortDir = -1;
    this.tableContainer = null;
    /** Chemin du fichier dont la cellule relance est actuellement en édition
     * inline (Lot 10) — au plus une ligne à la fois, jamais persisté au-delà
     * du rendu courant. `null` = aucune édition en cours. */
    this.editingRelanceFor = null;
    this.plugin = plugin;
  }
  getViewType() {
    return VIEW_TYPE_COURRIER_REGISTRE;
  }
  getDisplayText() {
    return "Registre des courriers";
  }
  getIcon() {
    return "list";
  }
  async onOpen() {
    this.registerEvent(this.app.vault.on("create", () => this.refresh()));
    this.registerEvent(this.app.vault.on("rename", () => this.refresh()));
    this.registerEvent(this.app.vault.on("delete", () => this.refresh()));
    this.registerEvent(this.app.metadataCache.on("changed", () => this.refresh()));
    await this.refresh();
  }
  async refresh() {
    this.rows = buildCourrierIndex(this.app, this.plugin.settings);
    this.render();
  }
  render() {
    const container = this.contentEl;
    container.empty();
    container.addClass("courrier-registre");
    const toolbar = container.createDiv({ cls: "courrier-registre-toolbar" });
    this.actionButton(toolbar, "courrier-registre-btn mod-cta", "Nouveau courrier", () => this.openNewCourrierModal());
    this.actionButton(toolbar, "courrier-registre-btn", "Actualiser", () => this.refresh());
    const searchInput = toolbar.createEl("input", {
      cls: "courrier-registre-search",
      attr: { type: "text", placeholder: "Rechercher (destinataire, objet, r\xE9f\xE9rence)\u2026" }
    });
    searchInput.value = this.filterText;
    searchInput.addEventListener("input", () => {
      this.filterText = searchInput.value;
      this.renderTable();
    });
    const statutSelect = toolbar.createEl("select", { cls: "courrier-registre-select" });
    statutSelect.createEl("option", { value: "", text: "Tous statuts" });
    for (const statut of STATUTS) statutSelect.createEl("option", { value: statut, text: statut });
    statutSelect.value = this.filterStatut;
    statutSelect.addEventListener("change", () => {
      this.filterStatut = statutSelect.value;
      this.renderTable();
    });
    const modeleSelect = toolbar.createEl("select", { cls: "courrier-registre-select" });
    modeleSelect.createEl("option", { value: "", text: "Tous types" });
    for (const key of Object.keys(TEMPLATES)) modeleSelect.createEl("option", { value: key, text: TEMPLATES[key].label });
    modeleSelect.value = this.filterModele;
    modeleSelect.addEventListener("change", () => {
      this.filterModele = modeleSelect.value;
      this.renderTable();
    });
    this.tableContainer = container.createDiv({ cls: "courrier-registre-body" });
    this.renderTable();
  }
  getFilteredSortedRows() {
    let rows = this.rows;
    if (this.filterText) {
      const q = this.filterText.toLowerCase();
      rows = rows.filter(
        (r) => r.destinataire.toLowerCase().includes(q) || r.objet.toLowerCase().includes(q) || r.ref.toLowerCase().includes(q)
      );
    }
    if (this.filterStatut) rows = rows.filter((r) => r.statut === this.filterStatut);
    if (this.filterModele) rows = rows.filter((r) => r.modele === this.filterModele);
    return [...rows].sort((a, b) => (a[this.sortKey] || "").localeCompare(b[this.sortKey] || "") * this.sortDir);
  }
  renderTable() {
    const container = this.tableContainer;
    if (!container) return;
    container.empty();
    if (this.rows.length === 0) {
      container.createDiv({ cls: "courrier-registre-empty" }).setText("Aucun courrier d\xE9tect\xE9 dans le coffre.");
      return;
    }
    const rows = this.getFilteredSortedRows();
    if (rows.length === 0) {
      container.createDiv({ cls: "courrier-registre-empty" }).setText("Aucun courrier ne correspond \xE0 la recherche.");
      return;
    }
    const table = container.createEl("table", { cls: "courrier-registre-table" });
    const thead = table.createEl("thead");
    const headRow = thead.createEl("tr");
    this.sortableHeader(headRow, "Date", "date");
    headRow.createEl("th", { text: "Destinataire" });
    headRow.createEl("th", { text: "Objet" });
    headRow.createEl("th", { text: "R\xE9f\xE9rence" });
    headRow.createEl("th", { text: "Type" });
    headRow.createEl("th", { text: "Statut" });
    this.sortableHeader(headRow, "Relance", "relance");
    headRow.createEl("th", { text: "" });
    const tbody = table.createEl("tbody");
    for (const row of rows) {
      const tr = tbody.createEl("tr", { cls: "courrier-registre-row", attr: { title: row.file.path } });
      if (isOverdue(row)) tr.addClass("courrier-registre-row-late");
      if (row.incomplete) tr.addClass("courrier-registre-row-incomplete");
      tr.createEl("td", { text: row.date || "\u2014" });
      tr.createEl("td", { text: row.destinataire || "\u2014" });
      tr.createEl("td", { text: row.objet || "\u2014" });
      tr.createEl("td", { text: row.ref || "\u2014" });
      tr.createEl("td", { text: row.modeleLabel });
      this.renderStatutCell(tr.createEl("td"), row);
      this.renderRelanceCell(tr.createEl("td"), row);
      const actionsTd = tr.createEl("td");
      this.actionButton(actionsTd, "courrier-registre-open-btn", "Ouvrir", () => this.openFile(row.file));
      tr.addEventListener("dblclick", () => {
        this.openFile(row.file).catch((err) => console.error(err));
      });
    }
  }
  /** Statut : sélecteur inline par ligne (Lot 10) — pas d'édition en masse,
   * une seule ligne à la fois, comme demandé. La valeur actuelle est
   * toujours ajoutée aux options même si elle ne fait plus partie de
   * `STATUTS` (ancienne valeur conservée dans un courrier existant). */
  renderStatutCell(td, row) {
    const select = td.createEl("select", { cls: "courrier-registre-statut-select" });
    const options = STATUTS.includes(row.statut) ? STATUTS : [row.statut, ...STATUTS];
    for (const statut of options) select.createEl("option", { value: statut, text: statut });
    select.value = row.statut;
    select.addEventListener("click", (evt) => evt.stopPropagation());
    select.addEventListener("change", (evt) => {
      evt.stopPropagation();
      this.applyStatut(row.file, select.value).catch((err) => console.error(err));
    });
  }
  async applyStatut(file, statut) {
    const result = await updateStatut(this.app, file, statut);
    if (result.success) await this.refresh();
  }
  /** Relance : affichage statique cliquable, édition inline légère à la
   * demande (Lot 10) — jamais de champ de saisie visible par défaut, pas de
   * glisser-déposer, pas de tableau surchargé. */
  renderRelanceCell(td, row) {
    if (this.editingRelanceFor === row.file.path) {
      const wrap = td.createDiv({ cls: "courrier-registre-relance-edit" });
      const dateInput = wrap.createEl("input", { cls: "courrier-registre-relance-input", attr: { type: "date" } });
      dateInput.value = row.relance;
      dateInput.addEventListener("click", (evt) => evt.stopPropagation());
      this.actionButton(wrap, "courrier-registre-mini-btn", "OK", () => this.applyRelance(row.file, dateInput.value));
      if (row.relance) {
        this.actionButton(wrap, "courrier-registre-mini-btn", "\u2715", () => this.applyClearRelance(row.file));
      }
      return;
    }
    const span = td.createSpan({ cls: "courrier-registre-relance-editable", text: row.relance || "\u2014" });
    span.addEventListener("click", (evt) => {
      evt.stopPropagation();
      this.editingRelanceFor = row.file.path;
      this.renderTable();
    });
  }
  async applyRelance(file, date) {
    if (!date) return;
    const result = await setRelance(this.app, file, date);
    this.editingRelanceFor = null;
    if (result.success) await this.refresh();
    else this.renderTable();
  }
  async applyClearRelance(file) {
    const result = await clearRelance(this.app, file);
    this.editingRelanceFor = null;
    if (result.success) await this.refresh();
    else this.renderTable();
  }
  sortableHeader(row, label, key) {
    const th = row.createEl("th", { cls: "courrier-registre-sortable", text: label + (this.sortKey === key ? this.sortDir === 1 ? " \u25B2" : " \u25BC" : "") });
    th.addEventListener("click", () => {
      if (this.sortKey === key) this.sortDir = this.sortDir === 1 ? -1 : 1;
      else {
        this.sortKey = key;
        this.sortDir = -1;
      }
      this.renderTable();
    });
  }
  actionButton(container, cls, label, onClick) {
    const btn = container.createEl("button", { cls, text: label });
    btn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      const result = onClick();
      if (result instanceof Promise) result.catch((err) => console.error(err));
    });
    return btn;
  }
  async openFile(file) {
    await this.app.workspace.getLeaf(false).openFile(file);
  }
  openNewCourrierModal() {
    new NewCourrierModal(this.app, this.plugin).open();
  }
};
async function activateCourrierRegistre(app) {
  const { workspace } = app;
  let leaf = workspace.getLeavesOfType(VIEW_TYPE_COURRIER_REGISTRE)[0];
  if (!leaf) {
    leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE_COURRIER_REGISTRE, active: true });
  }
  await workspace.revealLeaf(leaf);
}

// src/views/courrier-kanban-view.ts
var import_obsidian16 = require("obsidian");
var VIEW_TYPE_COURRIER_KANBAN = "courrier-kanban-view";
var CourrierKanbanView = class extends import_obsidian16.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.rows = [];
    this.boardContainer = null;
    this.plugin = plugin;
  }
  getViewType() {
    return VIEW_TYPE_COURRIER_KANBAN;
  }
  getDisplayText() {
    return "Kanban des courriers";
  }
  getIcon() {
    return "columns";
  }
  async onOpen() {
    this.registerEvent(this.app.vault.on("create", () => this.refresh()));
    this.registerEvent(this.app.vault.on("rename", () => this.refresh()));
    this.registerEvent(this.app.vault.on("delete", () => this.refresh()));
    this.registerEvent(this.app.metadataCache.on("changed", () => this.refresh()));
    await this.refresh();
  }
  async refresh() {
    this.rows = buildCourrierIndex(this.app, this.plugin.settings);
    this.render();
  }
  render() {
    const container = this.contentEl;
    container.empty();
    container.addClass("courrier-kanban");
    const toolbar = container.createDiv({ cls: "courrier-kanban-toolbar" });
    this.actionButton(toolbar, "courrier-kanban-btn mod-cta", "Nouveau courrier", () => this.openNewCourrierModal());
    this.actionButton(toolbar, "courrier-kanban-btn", "Actualiser", () => this.refresh());
    if (this.rows.length === 0) {
      container.createDiv({ cls: "courrier-kanban-empty" }).setText("Aucun courrier d\xE9tect\xE9 dans le coffre.");
      return;
    }
    this.boardContainer = container.createDiv({ cls: "courrier-kanban-board" });
    const duplicateKeys = this.computeDuplicateKeys();
    for (const statut of STATUTS) {
      this.renderColumn(this.boardContainer, statut, duplicateKeys);
    }
  }
  /** Une paire destinataire/objet apparaît plus d'une fois dans l'index —
   * le chemin du fichier n'est affiché sur la carte que dans ce cas
   * (contrainte explicite : "chemin uniquement si nécessaire pour
   * distinguer des doublons"). */
  computeDuplicateKeys() {
    var _a;
    const counts = /* @__PURE__ */ new Map();
    for (const row of this.rows) {
      const key = `${row.destinataire}|${row.objet}`;
      counts.set(key, ((_a = counts.get(key)) != null ? _a : 0) + 1);
    }
    const duplicates = /* @__PURE__ */ new Set();
    for (const [key, count] of counts) {
      if (count > 1) duplicates.add(key);
    }
    return duplicates;
  }
  renderColumn(board, statut, duplicateKeys) {
    const column = board.createDiv({ cls: "courrier-kanban-column" });
    const rowsForColumn = this.rows.filter((r) => r.statut === statut);
    column.createDiv({ cls: "courrier-kanban-column-header" }).setText(`${statut} (${rowsForColumn.length})`);
    const body = column.createDiv({ cls: "courrier-kanban-column-body" });
    body.addEventListener("dragover", (evt) => {
      evt.preventDefault();
    });
    body.addEventListener("drop", (evt) => {
      var _a;
      evt.preventDefault();
      const path = (_a = evt.dataTransfer) == null ? void 0 : _a.getData("text/plain");
      if (!path) return;
      this.handleDrop(path, statut).catch((err) => console.error(err));
    });
    if (rowsForColumn.length === 0) {
      body.createDiv({ cls: "courrier-kanban-column-empty" }).setText("Aucun courrier");
      return;
    }
    for (const row of rowsForColumn) {
      this.renderCard(body, row, duplicateKeys);
    }
  }
  renderCard(body, row, duplicateKeys) {
    const late = isOverdue(row);
    const card = body.createDiv({ cls: "courrier-kanban-card", attr: { draggable: "true", title: row.file.path } });
    if (row.incomplete) card.addClass("courrier-kanban-card-incomplete");
    if (late) card.addClass("courrier-kanban-card-late");
    card.addEventListener("dragstart", (evt) => {
      var _a;
      (_a = evt.dataTransfer) == null ? void 0 : _a.setData("text/plain", row.file.path);
    });
    card.addEventListener("dblclick", () => {
      this.openFile(row.file).catch((err) => console.error(err));
    });
    card.createDiv({ cls: "courrier-kanban-card-destinataire", text: row.destinataire || "\u2014" });
    card.createDiv({ cls: "courrier-kanban-card-objet", text: row.objet || "\u2014" });
    const meta = card.createDiv({ cls: "courrier-kanban-card-meta" });
    if (row.date) meta.createSpan({ cls: "courrier-kanban-card-date", text: row.date });
    if (row.ref) meta.createSpan({ cls: "courrier-kanban-card-ref", text: row.ref });
    if (row.relance) {
      meta.createSpan({ cls: late ? "courrier-kanban-card-relance-late" : "courrier-kanban-card-relance", text: late ? `\u26A0 ${row.relance}` : row.relance });
    }
    const key = `${row.destinataire}|${row.objet}`;
    if (duplicateKeys.has(key)) {
      card.createDiv({ cls: "courrier-kanban-card-path", text: row.file.path });
    }
    this.actionButton(card, "courrier-kanban-card-open-btn", "Ouvrir", () => this.openFile(row.file));
  }
  /** Appelée au dépôt d'une carte glissée dans une colonne — seul point
   * d'écriture du statut depuis cette vue, via le service central
   * `updateStatut` (Lot 10), qui gère déjà lui-même l'absence de
   * réécriture si le statut déposé est identique à celui déjà en place. */
  async handleDrop(path, statut) {
    var _a;
    const file = (_a = this.rows.find((r) => r.file.path === path)) == null ? void 0 : _a.file;
    if (!file) return;
    const result = await updateStatut(this.app, file, statut);
    if (result.success) await this.refresh();
  }
  actionButton(container, cls, label, onClick) {
    const btn = container.createEl("button", { cls, text: label });
    btn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      const result = onClick();
      if (result instanceof Promise) result.catch((err) => console.error(err));
    });
    return btn;
  }
  async openFile(file) {
    await this.app.workspace.getLeaf(false).openFile(file);
  }
  openNewCourrierModal() {
    new NewCourrierModal(this.app, this.plugin).open();
  }
};
async function activateCourrierKanban(app) {
  const { workspace } = app;
  let leaf = workspace.getLeavesOfType(VIEW_TYPE_COURRIER_KANBAN)[0];
  if (!leaf) {
    leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE_COURRIER_KANBAN, active: true });
  }
  await workspace.revealLeaf(leaf);
}

// src/views/courrier-contacts-view.ts
var import_obsidian18 = require("obsidian");

// src/modals/confirm-modal.ts
var import_obsidian17 = require("obsidian");
var ConfirmModal = class extends import_obsidian17.Modal {
  constructor(app, message, confirmLabel, onConfirm) {
    super(app);
    this.message = message;
    this.confirmLabel = confirmLabel;
    this.onConfirm = onConfirm;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("courrier-modal");
    contentEl.createEl("p", { text: this.message });
    new import_obsidian17.Setting(contentEl).addButton((btn) => btn.setButtonText("Annuler").onClick(() => this.close())).addButton(
      (btn) => btn.setButtonText(this.confirmLabel).setWarning().onClick(() => {
        const result = this.onConfirm();
        if (result instanceof Promise) result.catch((err) => console.error(err));
        this.close();
      })
    );
  }
  onClose() {
    this.contentEl.empty();
  }
};

// src/views/courrier-contacts-view.ts
var VIEW_TYPE_COURRIER_CONTACTS = "courrier-contacts-view";
var CourrierContactsView = class extends import_obsidian18.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.contacts = [];
    this.filterText = "";
    this.listContainer = null;
    this.plugin = plugin;
  }
  getViewType() {
    return VIEW_TYPE_COURRIER_CONTACTS;
  }
  getDisplayText() {
    return "Carnet d'adresses";
  }
  getIcon() {
    return "users";
  }
  async onOpen() {
    await ensureContactsFolder(this.app, this.plugin.settings);
    this.registerEvent(this.app.vault.on("create", () => this.refresh()));
    this.registerEvent(this.app.vault.on("rename", () => this.refresh()));
    this.registerEvent(this.app.vault.on("delete", () => this.refresh()));
    this.registerEvent(this.app.metadataCache.on("changed", () => this.refresh()));
    await this.refresh();
  }
  async refresh() {
    this.contacts = getContactsFromFolder(this.app, this.plugin.settings);
    this.render();
  }
  render() {
    const container = this.contentEl;
    container.empty();
    container.addClass("courrier-contacts");
    const toolbar = container.createDiv({ cls: "courrier-contacts-toolbar" });
    this.actionButton(toolbar, "courrier-contacts-btn mod-cta", "Nouveau contact", () => this.openCreateModal());
    const searchInput = toolbar.createEl("input", {
      cls: "courrier-contacts-search",
      attr: { type: "text", placeholder: "Rechercher un contact\u2026" }
    });
    searchInput.value = this.filterText;
    searchInput.addEventListener("input", () => {
      this.filterText = searchInput.value;
      this.renderList();
    });
    this.listContainer = container.createDiv({ cls: "courrier-contacts-list" });
    this.renderList();
  }
  getFilteredContacts() {
    if (!this.filterText) return this.contacts;
    const q = this.filterText.toLowerCase();
    return this.contacts.filter(
      (contact) => Object.entries(contact).some(([key, value]) => key !== "_filePath" && typeof value === "string" && value.toLowerCase().includes(q))
    );
  }
  renderList() {
    const container = this.listContainer;
    if (!container) return;
    container.empty();
    if (this.contacts.length === 0) {
      container.createDiv({ cls: "courrier-contacts-empty" }).setText("Aucun contact enregistr\xE9.");
      return;
    }
    const contacts = this.getFilteredContacts();
    if (contacts.length === 0) {
      container.createDiv({ cls: "courrier-contacts-empty" }).setText("Aucun contact ne correspond \xE0 la recherche.");
      return;
    }
    for (const contact of contacts) {
      this.renderItem(container, contact);
    }
  }
  isIncomplete(contact) {
    return CONTACT_FIELDS.some((field) => {
      if (!field.required) return false;
      const value = contact[field.key];
      return typeof value !== "string" || value.trim() === "";
    });
  }
  renderItem(container, contact) {
    const nom = typeof contact.nom === "string" ? contact.nom : "";
    const prenom = typeof contact.prenom === "string" ? contact.prenom : "";
    const organisation = typeof contact.organisation === "string" ? contact.organisation : "";
    const ville = typeof contact.ville === "string" ? contact.ville : "";
    const item = container.createDiv({ cls: "courrier-contacts-item" });
    if (this.isIncomplete(contact)) item.addClass("courrier-contacts-item-incomplete");
    const identity = item.createDiv({ cls: "courrier-contacts-item-identity" });
    identity.createSpan({ cls: "courrier-contacts-item-nom", text: [prenom, nom].filter(Boolean).join(" ") || "\u2014" });
    if (organisation) identity.createSpan({ cls: "courrier-contacts-item-organisation", text: organisation });
    if (ville) item.createDiv({ cls: "courrier-contacts-item-ville", text: ville });
    const actions = item.createDiv({ cls: "courrier-contacts-item-actions" });
    this.actionButton(actions, "courrier-contacts-item-btn", "Ouvrir", () => this.openContactFile(contact));
    this.actionButton(actions, "courrier-contacts-item-btn", "Modifier", () => this.openEditModal(contact));
    this.actionButton(actions, "courrier-contacts-item-btn courrier-contacts-item-btn-danger", "Supprimer", () => this.confirmDelete(contact));
  }
  resolveFile(contact) {
    if (!contact._filePath) return null;
    const file = this.app.vault.getAbstractFileByPath(contact._filePath);
    return file instanceof import_obsidian18.TFile ? file : null;
  }
  async openContactFile(contact) {
    const file = this.resolveFile(contact);
    if (!file) return;
    await this.app.workspace.getLeaf(false).openFile(file);
  }
  openCreateModal() {
    new ContactModal(this.app, null, (created) => this.createContact(created)).open();
  }
  openEditModal(contact) {
    const file = this.resolveFile(contact);
    if (!file) return;
    new ContactModal(this.app, contact, (updated) => this.editContact(file, updated)).open();
  }
  confirmDelete(contact) {
    const file = this.resolveFile(contact);
    if (!file) return;
    const nom = typeof contact.nom === "string" && contact.nom ? contact.nom : "ce contact";
    new ConfirmModal(this.app, `Supprimer d\xE9finitivement ${nom} ?`, "Supprimer", () => this.removeContact(file)).open();
  }
  /** Les trois méthodes suivantes sont le point d'entrée réel des actions
   * (créer/modifier/supprimer) — extraites des callbacks des modales pour
   * rester appelables directement depuis les tests, même convention que
   * `applyStatut`/`applyRelance` (registre et panneau, Lots 10-11) : le
   * vrai gestionnaire de clic encapsule une promesse qui ne peut plus être
   * attendue depuis son retour une fois branché sur un événement DOM. */
  async createContact(contact) {
    await saveContactToFile(this.app, this.plugin.settings, contact);
    await this.refresh();
  }
  async editContact(file, contact) {
    await updateContactFile(this.app, file, contact);
    await this.refresh();
  }
  async removeContact(file) {
    await deleteContactFile(this.app, file);
    await this.refresh();
  }
  actionButton(container, cls, label, onClick) {
    const btn = container.createEl("button", { cls, text: label });
    btn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      const result = onClick();
      if (result instanceof Promise) result.catch((err) => console.error(err));
    });
    return btn;
  }
};
async function activateCourrierContacts(app) {
  const { workspace } = app;
  let leaf = workspace.getLeavesOfType(VIEW_TYPE_COURRIER_CONTACTS)[0];
  if (!leaf) {
    leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE_COURRIER_CONTACTS, active: true });
  }
  await workspace.revealLeaf(leaf);
}

// src/settings-tab.ts
var import_obsidian19 = require("obsidian");
var CourrierSettingTab = class extends import_obsidian19.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    this.textSetting(containerEl, "Dossier des contacts", "contactsFolder", "Ressources/Contacts");
    this.textSetting(containerEl, "Dossier des textes types (mod\xE8les)", "modelesFolder", "Ressources/Modeles");
    this.textSetting(containerEl, "Dossier des archives", "archiveFolder", "Archives");
    new import_obsidian19.Setting(containerEl).setName("Design d'exportation (DOCX)").setHeading();
    this.textSetting(containerEl, "Police de caract\xE8res", "fontFamily", "Garamond");
    this.textSetting(containerEl, "Taille de la police", "fontSize", "22");
    new import_obsidian19.Setting(containerEl).setName("Exp\xE9diteur par d\xE9faut").setDesc("Utilis\xE9 pour pr\xE9remplir le champ exp\xE9diteur \xE0 la cr\xE9ation d'un courrier, et comme repli \xE0 l'export/l'impression si un courrier ne pr\xE9cise pas le sien. Toujours modifiable courrier par courrier.").setHeading();
    this.textSetting(containerEl, "Nom", "expediteurNom", "Mairie de Ville");
    this.textSetting(containerEl, "Organisation", "expediteurOrganisation", "");
    this.textSetting(containerEl, "Adresse", "expediteurAdresse", "1 place de la Mairie");
    this.textSetting(containerEl, "Compl\xE9ment d'adresse", "expediteurComplement", "");
    this.textSetting(containerEl, "Code postal", "expediteurCodePostal", "");
    this.textSetting(containerEl, "Ville", "expediteurVille", "");
    this.textSetting(containerEl, "Pays (facultatif)", "expediteurPays", "");
    this.textSetting(containerEl, "Lieu de signature", "expediteurLieuSignature", "H\xF4tel de Ville");
    this.textSetting(containerEl, "Image d'en-t\xEAte (chemin, facultatif)", "expediteurEnTeteImage", "Ressources/logo.png");
    this.textSetting(containerEl, "Image de signature (chemin, facultatif)", "expediteurSignatureImage", "Ressources/signature.png");
  }
  textSetting(containerEl, name, key, placeholder) {
    new import_obsidian19.Setting(containerEl).setName(name).addText((text) => {
      text.setPlaceholder(placeholder);
      text.setValue(this.plugin.settings[key]);
      text.onChange(async (value) => {
        this.plugin.settings[key] = value;
        await this.plugin.saveSettings();
      });
    });
  }
};

// src/api.ts
var import_obsidian20 = require("obsidian");
function asLine(label, value) {
  return value && value.trim() ? `${label} : ${value.trim()}` : "";
}
function buildSubmissionBody(data) {
  const intro = [
    `Je vous soumets mon manuscrit \xAB ${data.titre} \xBB`,
    data.genre ? ` (${data.genre})` : "",
    data.nombreMots ? `, ${data.nombreMots} mots` : "",
    "."
  ].join("");
  const details = [
    asLine("Manuscrit", data.manuscritPath),
    asLine("Document d\xE9j\xE0 export\xE9", data.documentExportePath)
  ].filter(Boolean);
  const synopsisBlock = data.synopsis && data.synopsis.trim() ? `Synopsis :
${data.synopsis.trim()}` : "";
  const blocks = [intro, synopsisBlock, details.join("\n"), "Je reste \xE0 votre disposition pour tout compl\xE9ment d'information."].filter(
    (block) => block.trim() !== ""
  );
  return blocks.join("\n\n");
}
function resolveSubmissionFolderPath(editionFolderPath) {
  if (!editionFolderPath || !editionFolderPath.trim()) return "";
  return `${editionFolderPath.trim()}/Soumissions`;
}
async function submissionFile(host, filePath) {
  var _a;
  const file = host.app.vault.getAbstractFileByPath(filePath);
  if (!(file instanceof import_obsidian20.TFile)) return null;
  const cache = host.app.metadataCache.getFileCache(file);
  const fm = (_a = cache == null ? void 0 : cache.frontmatter) != null ? _a : extractFrontmatter(await host.app.vault.read(file));
  return { file, fm };
}
async function exportSubmissionDocx(host, filePath) {
  const resolved = await submissionFile(host, filePath);
  if (!resolved) return { success: false, message: "Lettre de soumission introuvable." };
  return exportCourrierDocx(host.app, host.settings, resolved.file);
}
async function markApiSubmissionAsSent(host, filePath, dates = {}) {
  const resolved = await submissionFile(host, filePath);
  if (!resolved) return { success: false, message: "Lettre de soumission introuvable." };
  return markSubmissionAsSent(host.app, resolved.file, resolved.fm, dates);
}
function createSubmissionDraft(host, data) {
  if (!data || !data.titre || !data.titre.trim()) {
    return { success: false, message: "Titre du manuscrit manquant \u2014 impossible de pr\xE9parer une soumission." };
  }
  new NewCourrierModal(host.app, host, {
    templateKey: "commercial",
    title: `Soumission \u2014 ${data.titre.trim()}`,
    objet: `Soumission \xE9ditoriale \u2014 ${data.titre.trim()}`,
    initialBody: buildSubmissionBody(data),
    folderPath: resolveSubmissionFolderPath(data.editionFolderPath),
    submissionProjectName: data.titre.trim(),
    modelOrigin: "Mod\xE8le int\xE9gr\xE9 par d\xE9faut",
    pieceJointes: data.pieceJointes,
    exportManuscritDocx: data.exportManuscritDocx,
    exportEditorialDocumentDocx: data.exportEditorialDocumentDocx
  }).open();
  return { success: true };
}

// src/main.ts
var CourrierPlugin = class extends import_obsidian21.Plugin {
  constructor() {
    super(...arguments);
    /** Surface publique lue par des greffons compagnons (Lot 14B — voir
     * `api.ts`) — nommée `api` par convention Obsidian
     * (`app.plugins.plugins["courrier"].api`), même convention déjà en place
     * côté Feuillets (`app.plugins.plugins["feuillets"].api`). Aucun couplage
     * inverse : Courrier n'importe et ne référence jamais Feuillets. */
    this.api = {
      createSubmissionDraft: (data) => createSubmissionDraft(this, data),
      exportSubmissionDocx: (filePath) => exportSubmissionDocx(this, filePath),
      markSubmissionAsSent: (filePath, dates) => markApiSubmissionAsSent(this, filePath, dates)
    };
  }
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new CourrierSettingTab(this.app, this));
    this.registerView(VIEW_TYPE_COURRIER_PANEL, (leaf) => new CourrierPanelView(leaf, this));
    this.registerView(VIEW_TYPE_COURRIER_REGISTRE, (leaf) => new CourrierRegistreView(leaf, this));
    this.registerView(VIEW_TYPE_COURRIER_KANBAN, (leaf) => new CourrierKanbanView(leaf, this));
    this.registerView(VIEW_TYPE_COURRIER_CONTACTS, (leaf) => new CourrierContactsView(leaf, this));
    this.addRibbonIcon("mail", "Courrier", () => {
      void activateCourrierPanel(this.app);
    });
    this.addCommand({
      id: "open-panel",
      name: "Ouvrir le panneau",
      callback: () => {
        void activateCourrierPanel(this.app);
      }
    });
    this.addCommand({
      id: "export-docx",
      name: "Exporter en .docx",
      callback: () => {
        void this.exportActiveFileAsDocx();
      }
    });
    this.addCommand({
      id: "print-pdf",
      name: "Imprimer / enregistrer en .pdf",
      callback: () => {
        void this.printActiveFile();
      }
    });
    this.addCommand({
      id: "new-letter",
      name: "Cr\xE9er un document",
      callback: () => {
        new NewCourrierModal(this.app, this).open();
      }
    });
    this.addCommand({
      id: "open-registre",
      name: "Ouvrir le registre",
      callback: () => {
        void activateCourrierRegistre(this.app);
      }
    });
    this.addCommand({
      id: "open-kanban",
      name: "Ouvrir le kanban",
      callback: () => {
        void activateCourrierKanban(this.app);
      }
    });
    this.addCommand({
      id: "open-contacts",
      name: "Ouvrir les contacts",
      callback: () => {
        void activateCourrierContacts(this.app);
      }
    });
  }
  /** Résout le fichier actif et ses conditions d'éligibilité (aucune vue
   * n'est nécessaire pour ça — juste `workspace.getActiveFile()`, API
   * publique). L'orchestration proprement dite (validation, génération,
   * écriture) vit entièrement dans `exportCourrierDocx` (Lot 5), testable
   * sans passer par cette commande. */
  async exportActiveFileAsDocx() {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new import_obsidian21.Notice("Aucun courrier actif : ouvrez d'abord un fichier Markdown \xE0 exporter.");
      return;
    }
    if (file.extension !== "md") {
      new import_obsidian21.Notice("Le fichier actif n'est pas un courrier Markdown exportable.");
      return;
    }
    await exportCourrierDocx(this.app, this.settings, file);
  }
  /** Disponibilité de l'impression vérifiée EN PREMIER, avant même de
   * regarder s'il y a un fichier actif : sur mobile, le message le plus
   * utile est "l'impression n'est pas disponible ici", pas "aucun fichier
   * actif" — peu importe qu'un courrier soit ouvert ou non, l'issue est la
   * même. `printCourrier` revérifie cette même disponibilité en interne
   * (elle doit rester correcte même appelée directement, hors commande) ;
   * la dupliquer ici évite un aller-retour de préparation de fichier pour
   * rien quand on sait déjà que l'impression échouera. */
  async printActiveFile() {
    var _a;
    const availability = checkPrintAvailability();
    if (!availability.available) {
      new import_obsidian21.Notice((_a = availability.reason) != null ? _a : "Impression indisponible.");
      return;
    }
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new import_obsidian21.Notice("Aucun courrier actif : ouvrez d'abord un fichier Markdown \xE0 imprimer.");
      return;
    }
    if (file.extension !== "md") {
      new import_obsidian21.Notice("Le fichier actif n'est pas un courrier Markdown imprimable.");
      return;
    }
    await printCourrier(this.app, this.settings, file);
  }
  async loadSettings() {
    const stored = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, stored);
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
};
