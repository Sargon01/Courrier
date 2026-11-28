import { Notice, TFile, TFolder, type App } from "obsidian";
import { isKnownTemplateKey } from "../constants.js";
import type { CourrierSettings } from "../types.js";
import { preparePrintView } from "../export/print-view.js";
import { prepareCourrierDocx } from "../export/docx-export.js";
import { PRINT_DOCUMENT_CSS } from "../export/print-document.js";
import { extractFrontmatter, submissionStatus, waitForSubmissionArchive, withSubmissionWrite } from "../utils/frontmatter.js";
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
    expected: string[];
    canWrite(): Promise<boolean>;
    write(operation: () => Promise<void>): Promise<boolean>;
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
  if (new Set(expected).size !== expected.length || !expected.every((name): name is string => typeof name === "string"
    && /^[^/\\]+\.(?:pdf|docx)$/iu.test(name) && [...name].every(character => character.charCodeAt(0) >= 32))) return undefined;
  return { plan, expected, ...(fm.sans_lettre === true ? { withoutLetter: true } : {}) };
}

function recordCandidates(folder: TFolder): TFile[] {
  const rank = (file: TFile) => file.name === "Lettre.md" || file.name === "Soumission.md" ? 0 : 1;
  return folder.children.filter((child): child is TFile => child instanceof TFile && child.extension === "md")
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function isSubmissionRecord(fm: Record<string, unknown>): boolean {
  return isKnownTemplateKey(fm.modele) && (fm.dossier_editorial !== undefined
    || typeof fm.dossier_a_envoyer === "string" || typeof fm.dossier_archive === "string"
    || (typeof fm.projet === "string" && !!fm.projet.trim()));
}

export async function readSubmissionRecord(app: App, folder: TFolder): Promise<{ file: TFile; fm: Record<string, unknown> } | undefined> {
  for (const file of recordCandidates(folder)) {
    const fm = await app.vault.read(file).then(extractFrontmatter, () => app.metadataCache.getFileCache(file)?.frontmatter);
    if (fm && isSubmissionRecord(fm)) return { file, fm };
  }
  return undefined;
}

export function submissionRecipient(fm: Record<string, unknown>): string | undefined {
  const address = fm.modele === "note" ? fm.a ?? fm.destinataire : fm.destinataire;
  const lines = typeof address === "string" ? address.split(/\r?\n/u) : Array.isArray(address) ? address : [];
  return (typeof fm.destinataire_nom === "string" && fm.destinataire_nom.trim())
    || lines.find((line): line is string => typeof line === "string" && !!line.trim())?.trim()
    || undefined;
}

export const SUBMISSION_STAGING_PREFIX = "Archivage en cours - ";

export function submissionEdition(letter: TFile): TFolder | null {
  const submissions = letter.parent?.parent;
  return submissions?.name === "Soumissions" && !letter.parent?.name.startsWith(SUBMISSION_STAGING_PREFIX) ? submissions.parent : null;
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

function remapPath(path: string, from: string, to: string): string {
  return path === from || path.startsWith(from + "/") ? to + path.slice(from.length) : path;
}

function mapPlanPaths(plan: EditorialPacket, map: (path: string) => string): EditorialPacket {
  return {
    ...plan,
    projectRoot: map(plan.projectRoot),
    sources: plan.sources.map(map),
    ...(plan.letterSource ? { letterSource: map(plan.letterSource) } : {}),
    ...(plan.excerpt ? { excerpt: map(plan.excerpt) } : {}),
  };
}

/** Resolve paths relative to the current project after a portable import. */
export function submissionPlan(letter: TFile, fm: Record<string, unknown>, plan: EditorialPacket): EditorialPacket {
  const current = submissionEdition(letter)?.path;
  const previous = recordedEdition(fm);
  if (!current || !previous || current === previous) return plan;
  const projectPath = (edition: string) => edition.replace(/(?:\/_Feuillets)?\/[^/]+$/u, "");
  const from = projectPath(previous);
  const to = projectPath(current);
  if (!from || !to) return plan;
  return mapPlanPaths(plan, path => path === previous || path.startsWith(previous + "/")
    ? remapPath(path, previous, current) : remapPath(path, from, to));
}

export function isArchivedPath(path: string): boolean {
  return path.split("/").includes("Versions envoyées");
}

export async function remapSubmissionSources(app: App, oldPath: string, newPath: string): Promise<void> {
  if (isArchivedPath(oldPath) || oldPath.slice(oldPath.lastIndexOf("/") + 1).startsWith(SUBMISSION_STAGING_PREFIX)) return;
  for (const file of app.vault.getMarkdownFiles()) {
    if (!submissionEdition(file) || isArchivedPath(file.path)) continue;
    let pending: Promise<void> | undefined;
    while ((pending = waitForSubmissionArchive(file))) await pending;
    try {
      await withSubmissionWrite(file, async () => {
        const fm = extractFrontmatter(await app.vault.read(file));
        const data = editorialSubmission(fm);
        if (!data || !isSubmissionRecord(fm) || isSent(fm)) return;
        const resolved = submissionPlan(file, fm, data.plan);
        const plan = mapPlanPaths(resolved, path => remapPath(path, oldPath, newPath));
        const destination = submissionDestination(app, file, fm);
        const packagePath = destination?.path ?? fm.dossier_a_envoyer;
        if (JSON.stringify(plan) === JSON.stringify(data.plan) && packagePath === fm.dossier_a_envoyer) return;
        await app.fileManager.processFrontMatter(file, (current: Record<string, unknown>) => {
          if (isSent(current)) return;
          current.dossier_editorial = plan;
          current.dossier_a_envoyer = packagePath;
        });
      });
    } catch (error) {
      console.error("Impossible d’actualiser les sources de la soumission", file.path, error);
      new Notice(`Impossible d’actualiser les sources de la soumission · ${file.path}`);
    }
  }
}

export function missingPacketFiles(folder: TFolder | undefined | null, expected: readonly string[]): string[] {
  return expected.filter(name => !folder?.children.some(child => child instanceof TFile && child.name === name && child.stat?.size !== 0));
}

function packetHeading(identity?: PacketIdentity): string {
  return identity ? [identity.author, identity.title].filter(Boolean).join(" · ") : "";
}

export function isSent(fm: Record<string, unknown>): boolean {
  return typeof fm.dossier_archive === "string" || submissionStatus(fm) === "Envoyé";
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
  const tracked = !!submissionEdition(file) && !isArchivedPath(file.path) && isSubmissionRecord(fm);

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
  const plan = submissionPlan(file, fm, data.plan);
  const destinationPath = destination.path;
  const canWrite = async () => {
    if (waitForSubmissionArchive(file)) return false;
    const current = extractFrontmatter(await app.vault.read(file));
    const packet = editorialSubmission(current);
    return !!packet && !isSent(current) && submissionDestination(app, file, current)?.path === destinationPath
      && JSON.stringify(packet.expected) === JSON.stringify(data.expected)
      && JSON.stringify(submissionPlan(file, current, packet.plan)) === JSON.stringify(plan);
  };
  await api.open(plan, {
    destination: destinationPath,
    expected: data.expected,
    canWrite,
    write: async operation => {
      if (waitForSubmissionArchive(file)) return false;
      return withSubmissionWrite(file, async () => {
        if (!await canWrite()) return false;
        await operation();
        return true;
      });
    },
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
