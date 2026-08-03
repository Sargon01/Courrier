import { Notice, Platform, type App, type TFile } from "obsidian";
import { loadDocxImage, prepareExportData } from "./docx-export.js";
import { validateBeforeExport } from "../services/validation.js";
import { buildPrintHtml } from "./print-render.js";
import type { CourrierSettings } from "../types.js";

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
export function checkPrintAvailability(win?: { print?: unknown }): PrintAvailability {
  if (Platform.isMobile) {
    return { available: false, reason: "L'impression n'est pas disponible sur mobile — utilisez un ordinateur pour enregistrer ce courrier en PDF." };
  }
  const target = win ?? (typeof window !== "undefined" ? window : undefined);
  if (!target || typeof target.print !== "function") {
    return { available: false, reason: "L'impression n'est pas disponible sur cette plateforme." };
  }
  return { available: true };
}

export type PreparePrintResult = {
  success: true;
  html: string;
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
    });

    const project = typeof data.fm.projet === "string" ? data.fm.projet : "";
    const recipient = typeof data.fm.destinataire_nom === "string"
      ? data.fm.destinataire_nom
      : (typeof data.fm.destinataire === "string" ? data.fm.destinataire.split("\n")[0] : "");
    const recommendedFileName = project && recipient ? `Lettre - ${project} - ${recipient}.pdf` : `${file.basename}.pdf`;
    return {
      success: true,
      html,
      recommendedFileName,
      destinationFolderPath: typeof data.fm.dossier_a_envoyer === "string" ? data.fm.dossier_a_envoyer : (file.parent?.path || ""),
    };
  } catch (err) {
    console.error(err);
    const message = `Erreur de préparation de l'impression : ${err instanceof Error ? err.message : String(err)}`;
    return { success: false, message };
  }
}

const PRINT_AREA_CLASS = "courrier-print-area";
const PRINT_BODY_CLASS = "courrier-printing";
const PRINT_STYLE_CLASS = "courrier-print-runtime-style";

/** Feuille minimale injectée avec la racine imprimable. Le rendu ne dépend
 * ainsi pas de la présence de `styles.css` dans le dossier du plugin
 * installé — cause vérifiée du PDF blanc dans le coffre réel. */
const PRINT_RUNTIME_CSS = `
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

/** Insère le HTML préparé dans le conteneur d'impression — implémentation
 * par défaut, utilisée en production. `DOMParser` (API Web standard)
 * plutôt que `innerHTML` : les nœuds produits par `DOMParser` sont inertes
 * (un éventuel `<script>` n'exécute jamais, y compris après insertion dans
 * le document réel) — plus sûr, et évite l'écriture `innerHTML` que la
 * revue communautaire Obsidian signale. */
function defaultInsertHtml(container: HTMLElement, html: string, doc: Document): void {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  for (const node of Array.from(parsed.body.childNodes)) {
    container.appendChild(doc.importNode(node, true));
  }
}

export type HtmlInserter = (container: HTMLElement, html: string, doc: Document) => void;

export interface PrintOptions {
  win?: {
    print(): void;
    focus?(): void;
    addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
    requestAnimationFrame?: (callback: () => void) => number;
    setTimeout?: (callback: () => void, delay: number) => number;
    clearTimeout?: (id: number) => void;
  };
  doc?: Document;
  insertHtml?: HtmlInserter;
}

function installRuntimePrintStyle(doc: Document): HTMLElement | null {
  const existing = doc.querySelector ? doc.querySelector<HTMLElement>(`.${PRINT_STYLE_CLASS}`) : null;
  if (existing) return existing;
  if (!doc.head) return null;
  const style = doc.createElement("style");
  style.className = PRINT_STYLE_CLASS;
  style.textContent = PRINT_RUNTIME_CSS;
  doc.head.appendChild(style);
  return style;
}

async function waitForPrintAssets(doc: Document, area: HTMLElement): Promise<void> {
  const fontsReady = doc.fonts?.ready;
  const images = Array.from(area.querySelectorAll?.("img") ?? []);
  const imagePromises = images.filter((image) => !image.complete).map(
    (image) => new Promise<void>((resolve) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => resolve(), { once: true });
    })
  );
  const assets = Promise.all([fontsReady ?? Promise.resolve(), ...imagePromises]).then(() => undefined);
  await new Promise<void>((resolve) => {
    const timer = globalThis.setTimeout(resolve, 3000);
    void assets.finally(() => {
      globalThis.clearTimeout(timer);
      resolve();
    });
  });
}

function hasPrintableContent(html: string): boolean {
  return /<img\b/i.test(html) || html.replace(/<[^>]*>/g, "").replace(/&nbsp;|\s/gi, "").length > 0;
}

/** Attend deux passages de la boucle de rendu avant de continuer — corrige
 * un échec constaté en Obsidian réel (jamais reproductible par les tests
 * Node seuls, qui n'ont pas de moteur de rendu) : `win.print()` était
 * jusqu'ici appelé dans le MÊME tick que l'insertion du HTML dans
 * `.courrier-print-area` (`insertHtml`, juste avant). Ce conteneur passe de
 * `display: none` à visible uniquement via `@media print` (voir
 * styles.css) — si Chromium/Electron démarre son pipeline d'impression
 * avant d'avoir posé la mise en page et peint ce nouveau contenu (images en
 * data URI comprises), la page imprimée sort vide ou tronquée. Deux
 * `requestAnimationFrame` imbriqués est le correctif standard pour cette
 * classe de bug (le premier rAF est planifié APRÈS le prochain style/layout
 * pass, mais peut encore précéder le paint réel ; le second garantit que ce
 * paint a bien eu lieu avant de poursuivre). `win.requestAnimationFrame`
 * est optionnel : un `win` de test qui ne le fournit pas (voir
 * `tests/print-view.test.js`) continue sans attendre, comme avant ce
 * correctif — seul le comportement en Obsidian réel change. */
function waitForNextPaint(win: PrintOptions["win"]): Promise<void> {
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

/** Retire tout conteneur d'impression déjà présent — filet de sécurité si
 * un `afterprint` précédent n'a jamais déclenché le nettoyage (voir
 * `printCourrier`). Toujours appelée avant de créer un nouveau conteneur :
 * jamais plus d'un `.courrier-print-area` dans le document à la fois. */
function removeExistingPrintArea(doc: Document): void {
  doc.body.querySelector(`.${PRINT_AREA_CLASS}`)?.remove();
}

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
 *  3. création du conteneur d'impression (cachée à l'écran, visible
 *     uniquement via `@media print`, voir styles.css) et insertion du HTML
 *     préparé ;
 *  4. un unique appel à `window.print()` ;
 *  5. nettoyage du conteneur sur l'événement standard `afterprint` — qui se
 *     déclenche aussi bien après une impression réelle qu'après une
 *     annulation, garantissant le nettoyage dans les deux cas sans avoir à
 *     deviner l'issue de la boîte de dialogue système. */
export async function printCourrier(app: App, settings: CourrierSettings, file: TFile, options: PrintOptions = {}): Promise<PrintResult> {
  const win = options.win ?? (typeof window !== "undefined" ? window : undefined);
  const doc = options.doc ?? (typeof document !== "undefined" ? document : undefined);
  const insertHtml = options.insertHtml ?? defaultInsertHtml;

  const availability = checkPrintAvailability(win);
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

  let printArea: HTMLElement | null = null;
  let runtimeStyle: HTMLElement | null = null;
  let cleanupTimer: number | undefined;
  try {
    removeExistingPrintArea(doc);
    runtimeStyle = installRuntimePrintStyle(doc);
    // `doc.createElement` (Web API standard) plutôt que le raccourci
    // `createDiv()` d'Obsidian (suggéré par la revue automatisée, non
    // bloquant — avertissement, pas erreur) : `doc` est un paramètre
    // injectable par les tests (voir `PrintOptions.doc`), et `createDiv`
    // n'existe que sur le `Document` réel d'Obsidian au runtime, jamais sur
    // un faux `doc` de test. Ce conteneur est aussi attaché à la racine du
    // document (hors de toute vue Obsidian), pas un enfant d'un conteneur
    // existant — le cas d'usage visé par `createDiv()`.
    printArea = doc.createElement("div");
    printArea.className = PRINT_AREA_CLASS;
    doc.body.appendChild(printArea);

    insertHtml(printArea, prepared.html, doc);

    // La zone est volontairement hors écran (et non plus `display:none`,
    // voir styles.css) : cette lecture force le calcul de mise en page dans
    // Chromium/Electron avant le changement de média de `window.print()`.
    // Sans cela, Obsidian pouvait lancer la boîte système sur une page vide.
    void printArea.offsetHeight;

    await waitForPrintAssets(doc, printArea);

    const area = printArea;
    const cleanup = (): void => {
      if (cleanupTimer !== undefined) win.clearTimeout?.(cleanupTimer);
      area.remove();
      runtimeStyle?.remove();
      doc.body.classList?.remove(PRINT_BODY_CLASS);
    };
    doc.body.classList?.add(PRINT_BODY_CLASS);
    win.addEventListener(
      "afterprint",
      cleanup,
      { once: true }
    );

    // Filet de sécurité uniquement si Electron ne livre jamais
    // `afterprint` (annulation atypique/crash du dialogue). La racine n'est
    // jamais retirée juste après `print()`.
    cleanupTimer = win.setTimeout?.(cleanup, 120000);

    await waitForNextPaint(win);
    win.focus?.();
    new Notice(`Dans la boîte macOS, choisissez « Enregistrer au format PDF… » — nom conseillé : ${prepared.recommendedFileName} — destination : ${prepared.destinationFolderPath || "dossier du courrier"}.`, 10000);
    win.print();
    return { success: true };
  } catch (err) {
    printArea?.remove();
    runtimeStyle?.remove();
    doc.body.classList?.remove(PRINT_BODY_CLASS);
    console.error(err);
    const message = `Impression impossible : la fenêtre Obsidian n'a pas pu ouvrir la boîte système (${err instanceof Error ? err.message : String(err)}). Vous pouvez essayer la commande système Imprimer après avoir rouvert le courrier.`;
    new Notice(message, 8000);
    return { success: false, message };
  }
}
