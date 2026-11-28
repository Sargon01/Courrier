import { TFile, TFolder, type App } from "obsidian";
import { isKnownTemplateKey } from "../constants.js";
import type { CourrierSettings } from "../types.js";
import { preparePrintView } from "../export/print-view.js";
import { prepareCourrierDocx } from "../export/docx-export.js";
import { PRINT_DOCUMENT_CSS } from "../export/print-document.js";
import { extractFrontmatter } from "../utils/frontmatter.js";
import { tryNormalizeSafeVaultPath } from "../utils/vault-path.js";
import { resolvePageGeometry } from "../export/layout-geometry.js";
import { resolveEffectiveLetterFont } from "../export/layout-runtime.js";

export interface EditorialPacket {
  name: string;
  projectRoot: string;
  sources: string[];
  letterSource?: string;
  letterIndex?: number;
  format: "composite" | "pdf" | "docx";
  manuscript: "none" | "full" | "excerpt";
  excerpt?: string;
  manuscriptDocx: boolean;
  identity: boolean;
}

export interface EditorialSubmission {
  plan: EditorialPacket;
  expected: string[];
  withoutLetter?: true;
}

interface PacketIdentity { author: string; title: string }
interface PrintablePacketPart {
  html: string;
  css: string;
  lang: string;
  size: string;
  orientation: string;
  marginsMm: [number, number, number, number];
}

export interface PacketLetter {
  recipient?: string;
  tracked?: true;
  print(identity?: PacketIdentity): Promise<PrintablePacketPart>;
  docx(identity?: PacketIdentity): Promise<ArrayBuffer>;
}

interface FeuilletsPacketApi {
  open(plan: EditorialPacket, options: {
    destination: string;
    letter?: PacketLetter;
    canWrite(): Promise<boolean>;
  }): Promise<void>;
  readLetterSource(plan: EditorialPacket): Promise<string | undefined>;
}

export function feuilletsPacketApi(app: App): FeuilletsPacketApi | undefined {
  const plugin = (app as App & { plugins?: { plugins?: Record<string, { api?: { editorialPacket?: FeuilletsPacketApi } }> } })
    .plugins?.plugins?.feuillets;
  const api = plugin?.api?.editorialPacket;
  return typeof api?.open === "function" ? api : undefined;
}

function isEditorialPacket(value: unknown): value is EditorialPacket {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<EditorialPacket>;
  return typeof p.name === "string" && typeof p.projectRoot === "string" && Array.isArray(p.sources)
    && p.sources.every(path => typeof path === "string")
    && (p.format === "composite" || p.format === "pdf" || p.format === "docx")
    && (p.manuscript === "none" || p.manuscript === "full" || p.manuscript === "excerpt");
}

export function editorialSubmission(fm: Record<string, unknown>): EditorialSubmission | undefined {
  const plan = fm.dossier_editorial;
  const expected = fm.dossier_attendu;
  if (!isEditorialPacket(plan) || !Array.isArray(expected) || !expected.length) return undefined;
  if (!expected.every((name): name is string => typeof name === "string"
    && /^[^/\\]+\.(?:pdf|docx)$/iu.test(name) && [...name].every(character => character.charCodeAt(0) >= 32))) return undefined;
  return { plan, expected, ...(fm.sans_lettre === true ? { withoutLetter: true } : {}) };
}

export function submissionRecord(folder: TFolder): TFile | undefined {
  return folder.children.find((child): child is TFile => child instanceof TFile && child.name === "Lettre.md")
    ?? folder.children.find((child): child is TFile => child instanceof TFile && child.name === "Soumission.md")
    ?? folder.children.find((child): child is TFile => child instanceof TFile && child.extension === "md");
}

export function submissionRecipient(fm: Record<string, unknown>): string | undefined {
  return (typeof fm.destinataire_nom === "string" && fm.destinataire_nom.trim())
    || (typeof fm.destinataire === "string" ? fm.destinataire.split("\n").map(line => line.trim()).find(Boolean) : undefined)
    || undefined;
}

export function submissionEdition(letter: TFile): TFolder | null {
  const submissions = letter.parent?.parent;
  return submissions?.name === "Soumissions" ? submissions.parent : null;
}

function recordedEdition(fm: Record<string, unknown>): string | null {
  if (typeof fm.dossier_a_envoyer !== "string") return null;
  const path = tryNormalizeSafeVaultPath(fm.dossier_a_envoyer);
  return path?.match(/^(.+)\/Soumissions\/[^/]+\/Dossier à envoyer$/u)?.[1] ?? null;
}

export function submissionDestination(app: App, letter: TFile, fm: Record<string, unknown>): TFolder | null {
  const edition = submissionEdition(letter);
  if (!edition || !letter.parent || !recordedEdition(fm)) return null;
  const folder = app.vault.getAbstractFileByPath(`${letter.parent.path}/Dossier à envoyer`);
  return folder instanceof TFolder ? folder : null;
}

export function submissionArchive(app: App, letter: TFile, fm: Record<string, unknown>): TFolder | null {
  const edition = submissionEdition(letter);
  if (!edition || typeof fm.dossier_archive !== "string") return null;
  const path = tryNormalizeSafeVaultPath(fm.dossier_archive);
  const name = path?.match(/(?:^|\/)Versions envoyées\/([^/]+)$/u)?.[1];
  const folder = name ? app.vault.getAbstractFileByPath(`${edition.path}/Versions envoyées/${name}/Dossier à envoyer`) : null;
  return folder instanceof TFolder ? folder : null;
}

/** Vault paths persisted by an earlier draft follow the project after moving
 * or importing its physical tree. Keep the original YAML and sent files. */
export function submissionPlan(letter: TFile, fm: Record<string, unknown>, plan: EditorialPacket): EditorialPacket {
  const current = submissionEdition(letter)?.path;
  const previous = recordedEdition(fm);
  if (!current || !previous || current === previous) return plan;
  const projectPath = (edition: string) => edition.replace(/(?:\/_Feuillets)?\/[^/]+$/u, "");
  const from = projectPath(previous);
  const to = projectPath(current);
  if (!from || !to) return plan;
  const relocate = (path: string) => {
    if (path !== from && !path.startsWith(from + "/")) throw new Error("Chemin source du dossier introuvable dans le projet.");
    return to + path.slice(from.length);
  };
  return {
    ...plan,
    projectRoot: relocate(plan.projectRoot),
    sources: plan.sources.map(relocate),
    ...(plan.letterSource ? { letterSource: relocate(plan.letterSource) } : {}),
    ...(plan.excerpt ? { excerpt: relocate(plan.excerpt) } : {}),
  };
}

export function missingPacketFiles(folder: TFolder | undefined | null, expected: readonly string[]): string[] {
  return expected.filter(name => !folder?.children.some(child => child instanceof TFile && child.name === name && child.stat?.size !== 0));
}

function packetHeading(identity?: PacketIdentity): string {
  return identity ? [identity.author, identity.title].filter(Boolean).join(" · ") : "";
}

export function isSent(fm: Record<string, unknown>): boolean {
  const suivi = fm.suivi;
  return typeof fm.dossier_archive === "string" || Boolean(suivi && typeof suivi === "object" && "statut" in suivi && suivi.statut === "Envoyé");
}

function escapeText(text: string): string {
  return text.replace(/[&<>]/gu, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char] ?? char);
}

async function printPart(app: App, settings: CourrierSettings, file: TFile, identity?: PacketIdentity): Promise<PrintablePacketPart> {
  const result = await preparePrintView(app, settings, file);
  if (!result.success) throw new Error(result.message);
  const geometry = resolvePageGeometry(result.layout, settings.marginDxa);
  const font = resolveEffectiveLetterFont(result.layout, settings.fontFamily, settings.fontSize);
  const title = packetHeading(identity);
  const header = title ? `<div class="courrier-packet-heading">${escapeText(title)}</div>` : "";
  const fontFamily = font.family.replace(/[{};<>]/gu, "");
  return {
    html: header + result.html,
    css: `${PRINT_DOCUMENT_CSS}
      .courrier-print-page{--courrier-print-font-family:${fontFamily};--courrier-print-font-size:${font.sizePt}pt}
      .courrier-packet-heading{font-family:${fontFamily},serif;font-size:9pt;text-align:center;border-bottom:1px solid #ccc;margin-bottom:4mm;padding-bottom:2mm}
      .courrier-print-signature,.courrier-print-block-signature,.courrier-print-din-signature,.courrier-print-tr-signature{break-inside:avoid}`,
    lang: result.locale,
    size: result.layout.page.name,
    orientation: "portrait",
    marginsMm: [geometry.topMm, geometry.rightMm, geometry.bottomMm, geometry.leftMm],
  };
}

function letterRenderer(app: App, settings: CourrierSettings, file: TFile): PacketLetter {
  return {
    print: identity => printPart(app, settings, file, identity),
    docx: async identity => (await prepareCourrierDocx(app, settings, file, packetHeading(identity))).buffer,
  };
}

export function getPacketLetter(app: App, settings: CourrierSettings, filePath: string): PacketLetter | undefined {
  const path = tryNormalizeSafeVaultPath(filePath);
  const file = path ? app.vault.getAbstractFileByPath(path) : null;
  if (!(file instanceof TFile) || file.extension !== "md") return undefined;
  const fm = app.metadataCache.getFileCache(file)?.frontmatter;
  if (!fm || fm.sans_lettre === true || !isKnownTemplateKey(fm.modele)) return undefined;
  const tracked = !!submissionEdition(file) && !!file.parent && submissionRecord(file.parent) === file;

  const render = letterRenderer(app, settings, file);
  const ensureLetter = async () => {
    if (app.vault.getAbstractFileByPath(path ?? "") !== file
      || !isKnownTemplateKey(extractFrontmatter(await app.vault.read(file)).modele)) {
      throw new Error("La lettre Courrier n’est plus disponible.");
    }
  };
  return {
    recipient: submissionRecipient(fm),
    ...(tracked ? { tracked: true } : {}),
    print: async identity => { await ensureLetter(); return render.print(identity); },
    docx: async identity => { await ensureLetter(); return render.docx(identity); },
  };
}

export async function openEditorialSubmission(app: App, settings: CourrierSettings, file: TFile, fm: Record<string, unknown>): Promise<void> {
  const data = editorialSubmission(fm);
  if (!data) throw new Error("La configuration du dossier est invalide.");
  if (isSent(fm)) {
    const folder = fm.dossier_archive ? submissionArchive(app, file, fm) : submissionDestination(app, file, fm);
    const archived = folder?.children.find(child => child instanceof TFile && child.name === data.expected[0]);
    if (!(archived instanceof TFile)) throw new Error("Le premier fichier du dossier envoyé est introuvable.");
    await app.workspace.getLeaf(false).openFile(archived);
    return;
  }
  const destination = submissionDestination(app, file, fm);
  if (!destination) throw new Error("Le dossier à envoyer est introuvable.");
  const api = feuilletsPacketApi(app);
  if (!api) throw new Error("Activez Feuillets pour composer ce dossier.");
  await api.open(submissionPlan(file, fm, data.plan), {
    destination: destination.path,
    canWrite: async () => !isSent(extractFrontmatter(await app.vault.read(file))),
    ...(data.withoutLetter ? {} : { letter: letterRenderer(app, settings, file) }),
  });
}

/** The template is copied as body text. Exact generated address lines and
 * leading letter scaffolding are dropped from the copy only. */
export function editorialLetterBody(raw: string, generated: { sender: string; recipient: string; subject: string; date: string }): string {
  const canonical = (line: string) => line.trim().replace(/^[#*_ ]+|[*_ ]+$/gu, "").toLocaleLowerCase();
  const known = new Set([generated.sender, generated.recipient, generated.subject, generated.date]
    .flatMap(block => block.split("\n")).map(canonical).filter(Boolean));
  const lines = raw.trim().split(/\r?\n/u);
  while (lines.length) {
    const line = canonical(lines[0]);
    if (!line || known.has(line) || /^lettre d['’]accompagnement$/u.test(line)
      || /^(?:objet|expéditeur|destinataire|date)\s*:/u.test(line)) lines.shift();
    else break;
  }
  while (lines.length && (!lines[lines.length - 1]?.trim() || known.has(canonical(lines[lines.length - 1] ?? "")))) lines.pop();
  return lines.join("\n").trim();
}
