import { Notice, Platform, type App, type TFile } from "obsidian";
import { loadDocxImage, prepareExportData } from "./docx-export.js";
import { validateBeforeExport } from "../services/validation.js";
import { buildPrintHtml } from "./print-render.js";
import { buildStandalonePrintDocument } from "./print-document.js";
import { resolveEffectiveLetterFont } from "./layout-runtime.js";
import type { CourrierSettings, LetterLayoutProfile, LetterLocale } from "../types.js";

/** Résultat de la vérification de disponibilité de l'impression — jamais
 * une exception : un appelant doit toujours pouvoir afficher `reason`
 * directement à l'utilisatrice sans traitement supplémentaire. */
export interface PrintAvailability {
  available: boolean;
  reason?: string;
}

/** Vérifie que l'impression est réellement disponible sur cette
 * plateforme — API publique uniquement (`Platform.isMobile`, présence de
 * `window.print`). Contrairement à l'ancien export PDF (Electron,
 * `isDesktopOnly` de fait malgré un manifest disant le contraire — voir
 * INVENTORY.md §13.1), cette vérification est honnête et explicite plutôt
 * que de laisser échouer silencieusement une tentative d'impression.
 *
 * `win` optionnel plutôt qu'un paramètre par défaut `= window` : une
 * expression par défaut est évaluée dès l'appel, même quand le corps de la
 * fonction n'y accède jamais — référencer l'identifiant global `window`
 * ferait planter tout appel sans argument dans un environnement qui ne le
 * définit pas (le runtime de test `node --test`, notamment). `typeof
 * window !== "undefined"` teste l'existence du global sans jamais lever. */
export function checkPrintAvailability(): PrintAvailability {
  if (Platform.isMobile) {
    return { available: false, reason: "L'impression n'est pas disponible sur mobile — utilisez un ordinateur pour enregistrer ce courrier en PDF." };
  }
  return { available: true };
}

export type PreparePrintResult = {
  success: true;
  html: string;
  locale: LetterLocale;
  layout: LetterLayoutProfile;
  recommendedFileName: string;
  destinationFolderPath: string;
} | { success: false; message: string };

/** Prépare le HTML imprimable d'un courrier — lecture, validation,
 * chargement d'images, rendu. Ne touche jamais au DOM ni à `window` :
 * uniquement l'API Vault/metadataCache (via `prepareExportData`, Lot 5,
 * réutilisée telle quelle) et le moteur de rendu pur (`buildPrintHtml`,
 * ci-dessus). Validation systématiquement effectuée AVANT tout rendu — un
 * champ requis manquant renvoie `success:false` sans jamais construire de
 * HTML ni toucher au DOM. */
export async function preparePrintView(app: App, settings: CourrierSettings, file: TFile): Promise<PreparePrintResult> {
  try {
    const data = await prepareExportData(app, settings, file);

    const missing = validateBeforeExport(data.fm, data.template);
    if (missing.length > 0) {
      return { success: false, message: `Impression impossible — champ(s) requis manquant(s) : ${missing.join(", ")}` };
    }

    const [signatureImage, headerImage] = await Promise.all([
      loadDocxImage(app, data.signatureImagePath),
      loadDocxImage(app, data.enTeteImage),
    ]);

    const html = buildPrintHtml({
      locale: data.locale,
      profile: data.profile,
      placeDateLine: data.placeDateLine,
      layout: data.layout,
      marginDxa: settings.marginDxa,
      style: data.template.style,
      bodyRaw: data.bodyRaw,
      expediteur: data.expediteur,
      destinataire: data.destinataire,
      lieu: data.lieu,
      dateStr: data.dateStr,
      objet: data.objet,
      ref: data.ref,
      pj: data.fm.dossier_editorial ? "" : data.pj,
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
    });

    const project = typeof data.fm.projet === "string" ? data.fm.projet : "";
    const recipient = typeof data.fm.destinataire_nom === "string"
      ? data.fm.destinataire_nom
      : (typeof data.fm.destinataire === "string" ? data.fm.destinataire.split("\n")[0] : "");
    const recommendedFileName = project && recipient ? `Lettre - ${project} - ${recipient}.pdf` : `${file.basename}.pdf`;
    return {
      success: true,
      html,
      locale: data.locale,
      layout: data.layout,
      recommendedFileName,
      destinationFolderPath: typeof data.fm.dossier_a_envoyer === "string" ? data.fm.dossier_a_envoyer : (file.parent?.path || ""),
    };
  } catch (err) {
    console.error(err);
    const message = `Erreur de préparation de l'impression : ${err instanceof Error ? err.message : String(err)}`;
    return { success: false, message };
  }
}

export interface PrintOptions {
  win?: {
    print?(): void;
    focus?(): void;
    addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
    requestAnimationFrame?: (callback: () => void) => number;
    setTimeout?: (callback: () => void, delay: number) => number;
    clearTimeout?: (id: number) => void;
  };
  doc?: Document;
}

interface PrintWindow {
  print(): void;
  focus?(): void;
  addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
  requestAnimationFrame?: (callback: () => void) => number;
  setTimeout?: (callback: () => void, delay: number) => number;
  clearTimeout?: (id: number) => void;
}

interface PrintFrame extends HTMLIFrameElement {
  srcdoc: string;
}

function createPrintFrame(doc: Document): { frame: PrintFrame; legacy: boolean } {
  if (typeof doc.body.createEl === "function") {
    const frame = doc.body.createEl("iframe", {
      cls: "courrier-print-frame",
      attr: { title: "Courrier à imprimer", "aria-hidden": "true" },
    });
    return { frame, legacy: false };
  }
  const createElement = Reflect.get(doc, "createElement");
  if (typeof createElement !== "function") {
    throw new Error("Le document actif ne fournit pas l'helper de création d'iframe.");
  }
  const frame = Reflect.apply(createElement, doc, ["iframe"]) as PrintFrame;
  frame.className = "courrier-print-frame";
  doc.body.appendChild(frame);
  return { frame, legacy: true };
}

function removeExistingPrintFrame(doc: Document): void {
  Array.from(doc.body.children)
    .find((child) => child.className.split(" ").includes("courrier-print-frame"))
    ?.remove();
}

async function waitForFrameLoad(frame: PrintFrame, win: NonNullable<PrintOptions["win"]>): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let timer: number | undefined;
    const finish = (): void => {
      if (timer !== undefined) win.clearTimeout?.(timer);
      resolve();
    };
    frame.addEventListener("load", finish, { once: true });
    if (typeof win.setTimeout === "function") {
      timer = win.setTimeout(() => reject(new Error("Le document d'impression n'a pas été chargé à temps.")), 3000);
    }
  });
}

async function waitForPrintAssets(doc: Document, win: PrintWindow): Promise<void> {
  const fontsReady = doc.fonts?.ready;
  const images = Array.from(doc.images);
  const imagePromises = images.filter((image) => !image.complete).map(
    (image) => new Promise<void>((resolve) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => resolve(), { once: true });
    })
  );
  const assets = Promise.all([fontsReady ?? Promise.resolve(), ...imagePromises]).then(() => undefined);
  if (typeof win.setTimeout !== "function" || typeof win.clearTimeout !== "function") {
    await assets;
    return;
  }
  const setTimeout = win.setTimeout;
  const clearTimeout = win.clearTimeout;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 3000);
    void assets.finally(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function hasPrintableContent(html: string): boolean {
  return /<img\b/i.test(html) || html.replace(/<[^>]*>/g, "").replace(/&nbsp;|\s/gi, "").length > 0;
}

/** Attend deux passages de la boucle de rendu de la fenêtre imprimée. */
function waitForNextPaint(win: PrintWindow): Promise<void> {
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

export type PrintResult = { success: true } | { success: false; message: string };

/** Orchestration complète de l'impression / "enregistrement en PDF" —
 * remplace `exportCourrierPdf` (reference/main.js, Electron) par un flux
 * entièrement fondé sur l'API Web standard `window.print()` : Courrier ne
 * génère et n'écrit jamais de PDF lui-même — c'est la boîte de dialogue
 * d'impression du système qui, sur choix de l'utilisatrice, produit le
 * PDF (voir INVENTORY.md §14).
 *
 * Ordre strict des étapes :
 *  1. disponibilité de l'impression (mobile / `window.print` absent) —
 *     échec immédiat, aucune lecture de fichier, aucun rendu ;
 *  2. préparation + validation (`preparePrintView`) — échec immédiat, DOM
 *     jamais touché, `window.print()` jamais appelé ;
 *  3. création et chargement de l'iframe autonome ;
 *  4. un unique appel à la fenêtre d'impression de l'iframe ;
 *  5. nettoyage de l'iframe sur l'événement standard `afterprint` — qui se
 *     déclenche aussi bien après une impression réelle qu'après une
 *     annulation, garantissant le nettoyage dans les deux cas sans avoir à
 *     deviner l'issue de la boîte de dialogue système. */
export async function printCourrier(app: App, settings: CourrierSettings, file: TFile, options: PrintOptions = {}): Promise<PrintResult> {
  const win = options.win ?? (typeof window !== "undefined" ? window : undefined);
  const doc = options.doc ?? (typeof document !== "undefined" ? document : undefined);

  const availability = checkPrintAvailability();
  if (!availability.available) {
    const message = availability.reason ?? "Impression indisponible.";
    new Notice(message, 6000);
    return { success: false, message };
  }
  if (!win || !doc?.body) {
    const message = "Impression impossible : la fenêtre Obsidian ne fournit pas de document actif pour préparer la page.";
    new Notice(message, 8000);
    return { success: false, message };
  }

  const prepared = await preparePrintView(app, settings, file);
  if (!prepared.success) {
    new Notice(prepared.message, 6000);
    return prepared;
  }
  if (!hasPrintableContent(prepared.html)) {
    const message = "Impression impossible : le courrier ne contient aucun contenu imprimable.";
    new Notice(message, 8000);
    return { success: false, message };
  }

  let frame: PrintFrame | null = null;
  let frameWin: PrintWindow | null = null;
  let cleanupTimer: number | undefined;
  try {
    removeExistingPrintFrame(doc);
    const created = createPrintFrame(doc);
    frame = created.frame;
    const standaloneHtml = buildStandalonePrintDocument(prepared.html, prepared.layout, settings.marginDxa, prepared.locale);
    if (created.legacy) {
      frame.srcdoc = standaloneHtml;
      if (typeof win.print !== "function") throw new Error("La fenêtre d'impression de compatibilité ne fournit pas print().");
      frameWin = { ...win, print: () => win.print?.() };
    } else {
      const loadPromise = waitForFrameLoad(frame, win);
      frame.srcdoc = standaloneHtml;
      await loadPromise;
      const frameDoc = frame.contentDocument;
      frameWin = frame.contentWindow;
      if (!frameDoc || !frameWin) throw new Error("Le document autonome d'impression est indisponible.");
      if (typeof frameWin.print !== "function") throw new Error("La fenêtre autonome d'impression ne fournit pas print().");
      const font = resolveEffectiveLetterFont(prepared.layout, settings.fontFamily, settings.fontSize);
      frameDoc.documentElement.style.setProperty("--courrier-print-font-family", font.family);
      frameDoc.documentElement.style.setProperty("--courrier-print-font-size", `${font.sizePt}pt`);
      await waitForPrintAssets(frameDoc, frameWin);
    }

    if (!frameWin) throw new Error("La fenêtre autonome d'impression est indisponible.");
    const cleanup = (): void => {
      if (cleanupTimer !== undefined) win.clearTimeout?.(cleanupTimer);
      frame?.remove();
    };
    frameWin.addEventListener(
      "afterprint",
      cleanup,
      { once: true }
    );

    // Filet de sécurité uniquement si Electron ne livre jamais
    // `afterprint` (annulation atypique/crash du dialogue). La racine n'est
    // jamais retirée juste après `print()`.
    cleanupTimer = win.setTimeout?.(cleanup, 120000);

    await waitForNextPaint(frameWin);
    frameWin.focus?.();
    new Notice(`Dans la boîte macOS, choisissez « Enregistrer au format PDF… » — nom conseillé : ${prepared.recommendedFileName} — destination : ${prepared.destinationFolderPath || "dossier du courrier"}.`, 10000);
    frameWin.print();
    return { success: true };
  } catch (err) {
    frame?.remove();
    console.error(err);
    const message = `Impression impossible : la fenêtre Obsidian n'a pas pu ouvrir la boîte système (${err instanceof Error ? err.message : String(err)}). Vous pouvez essayer la commande système Imprimer après avoir rouvert le courrier.`;
    new Notice(message, 8000);
    return { success: false, message };
  }
}
