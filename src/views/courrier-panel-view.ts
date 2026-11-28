import { ItemView, Modal, Notice, Setting, TFile, type App, type WorkspaceLeaf } from "obsidian";
import { extractFrontmatter, updateField } from "../utils/frontmatter.js";
import { exportCourrierDocx } from "../export/docx-export.js";
import { printCourrier } from "../export/print-view.js";
import { NewCourrierModal } from "../modals/new-courrier-modal.js";
import { EditCourrierInfoModal } from "../modals/edit-courrier-info-modal.js";
import { buildCourrierSummary } from "./courrier-summary.js";
import { ContactSearchField } from "./contact-search-field.js";
import { isKnownTemplateKey, STATUTS } from "../constants.js";
import { insertFormuleAppel, insertFormulePolitesse } from "../services/courrier-body.js";
import { getLetterProfile } from "../services/letter-profiles.js";
import { clearRelance, setRelance, updateStatut } from "../services/courrier-suivi.js";
import { addPieceJointe, getPieceJointes, markSubmissionAsSent, removePieceJointe } from "../services/courrier-submission.js";
import { editorialSubmission, missingPacketFiles, openEditorialSubmission, submissionDestination } from "../services/editorial-packet.js";
import type { CourrierFrontmatter, CourrierSettings } from "../types.js";

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

type PanelInput = HTMLInputElement | HTMLTextAreaElement;

function editableControl(element: HTMLElement | undefined): PanelInput | undefined {
  return element?.tagName === "INPUT" || element?.tagName === "TEXTAREA" ? element as PanelInput : undefined;
}

/** Same controls retain their keys even when a section gains a row. */
function panelControls(container: HTMLElement): Map<string, HTMLElement> {
  const controls = new Map<string, HTMLElement>();
  const occurrences = new Map<string, number>();
  for (const element of Array.from(container.querySelectorAll<HTMLElement>("input, textarea, select, button"))) {
    const section = element.closest(".courrier-panel-section")?.firstElementChild?.textContent;
    const label = element.tagName === "BUTTON" ? element.textContent : element.getAttribute("rows");
    const group = [section, element.tagName, element.className, label].join("|");
    const occurrence = (occurrences.get(group) ?? 0) + 1;
    occurrences.set(group, occurrence);
    controls.set(`${group}|${occurrence}`, element);
  }
  return controls;
}

export const VIEW_TYPE_COURRIER_PANEL = "courrier-panel-view";

/** Sous-ensemble minimal du plugin dont la vue a besoin — pas la classe
 * `Plugin` concrète, pour éviter toute dépendance circulaire avec
 * `main.ts` (qui importe cette vue pour l'enregistrer) et pour rester
 * testable avec un simple objet `{ settings, saveSettings }`. Même pattern
 * que `ChronoHost` (Lot 3) — élargi au Lot 8 avec `saveSettings` pour que
 * la vue puisse servir d'hôte à `NewCourrierModal` (qui en a besoin pour
 * `nextChronoRef`), sans introduire un second type d'hôte. */
export interface CourrierPanelHost {
  settings: CourrierSettings;
  saveSettings(): Promise<void>;
}

class MarkSubmissionSentModal extends Modal {
  private dateEnvoi = new Date().toISOString().slice(0, 10);
  private dateRelance: string;

  constructor(app: App, currentRelance: string, private onConfirm: (dateEnvoi: string, dateRelance: string) => Promise<void>) {
    super(app);
    this.dateRelance = currentRelance;
  }

  onOpen(): void {
    this.contentEl.createEl("h3", { text: "Marquer la soumission comme envoyée" });
    new Setting(this.contentEl).setName("Date d’envoi").addText((text) => {
      text.inputEl.type = "date";
      text.setValue(this.dateEnvoi).onChange((value) => { this.dateEnvoi = value; });
    });
    new Setting(this.contentEl).setName("Date de relance (facultative)").addText((text) => {
      text.inputEl.type = "date";
      text.setValue(this.dateRelance).onChange((value) => { this.dateRelance = value; });
    });
    new Setting(this.contentEl)
      .addButton((button) => button.setButtonText("Annuler").onClick(() => this.close()))
      .addButton((button) => button.setButtonText("Confirmer l’envoi").setCta().onClick(() => {
        if (!this.dateEnvoi) { new Notice("La date d’envoi est obligatoire."); return; }
        void this.onConfirm(this.dateEnvoi, this.dateRelance);
        this.close();
      }));
  }
}

/** Panneau latéral principal de Courrier — restauré en formulaire éditable
 * par sections aux Lots 13/14 (voir AUDIT-FIDELITE.md), après un Lot 7
 * volontairement en lecture seule. Sans registre, kanban ni contacts (vues
 * dédiées séparées), sans publipostage/historique/e-mail/archivage/aperçu
 * de modèle (toujours hors périmètre — voir RECONSTRUCTION_PLAN.md, Lot
 * 14A).
 *
 * Les deux seules API touchées pour l'export/impression sont les
 * orchestrateurs déjà validés (`exportCourrierDocx`, Lot 5 ;
 * `printCourrier`, Lot 6) — jamais modifiés ici, seulement appelés. */
export class CourrierPanelView extends ItemView {
  private plugin: CourrierPanelHost;
  private currentFile: TFile | null = null;
  private panelOpen = false;
  private listening = false;
  private renderRequest = 0;
  private replacingContent = false;
  private expediteurField: ContactSearchField | null = null;
  private destinataireField: ContactSearchField | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: CourrierPanelHost) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_COURRIER_PANEL;
  }

  getDisplayText(): string {
    return "Courrier";
  }

  getIcon(): string {
    return "mail";
  }

  async onOpen(): Promise<void> {
    this.panelOpen = true;
    if (!this.listening) {
      this.listening = true;
      this.registerEvent(this.app.workspace.on("file-open", () => this.render()));
      this.registerEvent(this.app.metadataCache.on("changed", file => {
        if (file === this.activeMarkdownFile()) return this.render();
      }));
      this.register(() => {
        this.listening = false;
        this.clearPanel();
      });
    }
    await this.render();
  }

  onClose(): Promise<void> {
    this.clearPanel();
    return Promise.resolve();
  }

  private clearPanel(): void {
    this.panelOpen = false;
    this.renderRequest++;
    this.currentFile = null;
    this.expediteurField = null;
    this.destinataireField = null;
    this.contentEl.empty();
  }

  private activeMarkdownFile(): TFile | null {
    const file = this.app.workspace.getActiveFile();
    return file?.extension === "md" ? file : null;
  }

  async render(): Promise<void> {
    if (!this.panelOpen) return;
    const request = ++this.renderRequest;
    const file = this.activeMarkdownFile();
    const fm = file ? await this.readFrontmatter(this.app, file).catch((error: unknown) => {
      console.error(error);
      return null;
    }) : null;
    if (!this.panelOpen || request !== this.renderRequest || file !== this.activeMarkdownFile()) return;

    // file-open and changed can overlap while Obsidian indexes a new file.
    // Only the current request may replace the panel and its file context.
    const container = this.contentEl;
    const panelWindow = container.win as Window & { createDiv: typeof createDiv };
    const content = panelWindow.createDiv();
    const nextFile = fm && isKnownTemplateKey(fm.modele) ? file : null;
    const previous = panelControls(container);
    const focusKey = Array.from(previous).find(([, element]) => element === container.ownerDocument.activeElement)?.[0];
    const sameFile = nextFile === this.currentFile;
    if (!sameFile && focusKey) previous.get(focusKey)?.blur();
    if (request !== this.renderRequest || file !== this.activeMarkdownFile()) return;
    const scrollTop = container.scrollTop;

    this.expediteurField = null;
    this.destinataireField = null;
    const globalActions = content.createDiv({ cls: "courrier-panel-global-actions" });
    this.actionButton(globalActions, "courrier-panel-btn mod-cta", "Nouveau courrier", () => this.openNewCourrierModal());

    if (nextFile && fm) {
      this.renderSummary(content, nextFile, buildCourrierSummary(fm), fm);
    } else if (file) {
      content.createDiv({ cls: "courrier-panel-empty" }).setText("Ce fichier n'est pas un courrier (aucun modèle reconnu dans sa frontmatter).");
    } else {
      this.renderEmptyState(content);
    }

    const controls = panelControls(content);
    for (const [key, element] of controls) {
      const input = editableControl(element);
      if (!input) continue;
      input.defaultValue = input.value;
      const prior = sameFile ? editableControl(previous.get(key)) : undefined;
      if (prior && prior.value !== prior.defaultValue) {
        input.value = prior.value;
        if (input.hasClass("courrier-panel-contact-search")) input.dispatchEvent(new Event("input"));
      }
    }
    const priorFocus = sameFile && focusKey ? editableControl(previous.get(focusKey)) : undefined;
    const start = priorFocus?.selectionStart;
    const end = priorFocus?.selectionEnd;
    const direction = priorFocus?.selectionDirection;

    this.currentFile = nextFile;
    container.addClass("courrier-panel");
    this.replacingContent = true;
    try {
      container.replaceChildren(...Array.from(content.childNodes));
      if (sameFile && focusKey) {
        const target = controls.get(focusKey);
        target?.focus({ preventScroll: true });
        if (start != null && end != null) editableControl(target)?.setSelectionRange(start, end, direction ?? undefined);
      }
    } finally {
      this.replacingContent = false;
    }
    container.scrollTop = scrollTop;
  }

  private async readFrontmatter(app: App, file: TFile): Promise<CourrierFrontmatter> {
    const cache = app.metadataCache.getFileCache(file);
    if (cache && cache.frontmatter) return cache.frontmatter;
    const rawContent = await app.vault.read(file);
    return extractFrontmatter(rawContent);
  }

  private renderEmptyState(container: HTMLElement): void {
    container.createDiv({ cls: "courrier-panel-empty" }).setText("Ouvrez un courrier Markdown pour afficher son résumé.");
  }

  /** Formulaire en sections — Document / Expéditeur / Destinataire / Suivi
   * / Actions (Lot 13), enrichi au Lot 14A de la recherche de contact
   * (`ContactSearchField`), du lieu d'envoi et de la signature (avec repli
   * sur les réglages, voir AUDIT-FIDELITE.md), et des formules d'appel/
   * politesse (`FORMULES_APPEL`/`FORMULES_POLITESSE`, portées au Lot 1
   * mais jamais utilisées avant ce lot). */
  private renderSummary(container: HTMLElement, file: TFile, summary: ReturnType<typeof buildCourrierSummary>, fm: CourrierFrontmatter): void {
    const profile = getLetterProfile(fm.locale);
    const withoutLetter = fm.sans_lettre === true;
    const canSaveOnBlur = () => !this.replacingContent;

    const toolbar = container.createDiv({ cls: "courrier-panel-toolbar" });
    this.actionButton(toolbar, "courrier-panel-btn", withoutLetter ? "Ouvrir la soumission" : "Ouvrir le courrier", () => this.openCurrentFile());
    this.actionButton(toolbar, "courrier-panel-btn", "Actualiser", () => this.render());

    if (!withoutLetter) this.renderSection(container, "Document", (body) => {
      this.summaryRow(body, "Type", summary.templateLabel);
      this.summaryRow(body, "Pays / langue", profile.label);
      this.summaryRow(body, "Objet", summary.objet || "—");
      this.summaryRow(body, "Référence", summary.ref || "—");
      this.summaryRow(body, "Date", summary.date || "—");
      this.summaryRow(body, "Modèle Courrier", summary.modelOrigin);
      this.renderFormulesRow(body, file, profile);
    });

    if (!withoutLetter) this.renderSection(container, "Expéditeur", (body) => {
      this.expediteurField = new ContactSearchField(this.app, file, this.plugin.settings, "expediteur", fm, fm.locale, canSaveOnBlur);
      this.expediteurField.render(body, asString(fm.expediteur));
      this.renderTextField(body, file, "Lieu d'envoi", "lieu", asString(fm.lieu) || this.plugin.settings.expediteurLieuSignature);
      this.renderEditableField(body, file, "Signature", "signature", asString(fm.signature), 2);
    });

    this.renderSection(container, "Destinataire", (body) => {
      this.destinataireField = new ContactSearchField(this.app, file, this.plugin.settings, "destinataire", fm, fm.locale, canSaveOnBlur);
      this.destinataireField.render(body, asString(fm.destinataire));
    });

    this.renderSection(container, "Pièces jointes", (body) => {
      const packet = editorialSubmission(fm);
      if (packet) {
        const missing = new Set(missingPacketFiles(submissionDestination(this.app, file, fm), packet.expected));
        for (const name of packet.expected) body.createDiv({ cls: "courrier-panel-empty",
          text: missing.has(name) && !fm.dossier_archive ? `À intégrer · ${name}` : name });
      } else this.renderPieceJointes(body, file, fm, summary.statut);
    });

    this.renderSection(container, "Suivi", (body) => {
      this.renderStatutRow(body, summary.statut, Boolean(editorialSubmission(fm)));
      this.renderRelanceSection(body, summary.relance);
    });

    // Champs manquants affichés mais jamais bloquants pour l'ouverture du
    // panneau (contrainte explicite du Lot 7) — seul l'export réel est
    // bloqué, par `validateBeforeExport` en amont dans les orchestrateurs.
    if (!withoutLetter && summary.missingFields.length > 0) {
      container.createDiv({ cls: "courrier-panel-missing" }).setText(`Champs requis manquants : ${summary.missingFields.join(", ")}`);
    }

    this.renderSection(container, "Actions", (body) => {
      if (!withoutLetter) this.actionButton(body, "courrier-panel-btn", "Modifier les informations", () => this.openEditInfoModal());
      if (editorialSubmission(fm)) {
        this.actionButton(body, "courrier-panel-btn mod-cta", "Aperçu et export", async () => {
          try { await openEditorialSubmission(this.app, this.plugin.settings, file, fm); }
          catch (error) { new Notice(error instanceof Error ? error.message : String(error)); }
        });
      } else {
        this.actionButton(body, "courrier-panel-btn mod-cta", "Exporter en DOCX", () => this.exportDocx());
        this.actionButton(body, "courrier-panel-btn", "Imprimer / enregistrer en PDF", () => this.printPdf());
      }
      // « Envoyé » n'est plus proposé une fois déjà atteint (Lot 14C) —
      // la liste de pièces jointes est alors figée (voir
      // `renderPieceJointes`), inutile de proposer de la re-figer.
      if (summary.statut !== "Envoyé" && !fm.dossier_archive) {
        this.actionButton(body, "courrier-panel-btn", "Marquer comme envoyé", () => {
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
  private renderPieceJointes(container: HTMLElement, file: TFile, fm: CourrierFrontmatter, statut: string): void {
    const locked = statut === "Envoyé";
    const items = getPieceJointes(fm);

    if (items.length === 0) {
      container.createDiv({ cls: "courrier-panel-empty" }).setText("Aucune pièce jointe prévue.");
    } else {
      const list = container.createDiv({ cls: "courrier-panel-pj-list" });
      for (const path of items) {
        const row = list.createDiv({ cls: "courrier-panel-pj-row" });
        const name = row.createSpan({ cls: "courrier-panel-pj-name", text: path.split("/").pop() || path });
        name.setAttr("title", path);
        name.addEventListener("click", () => {
          this.openPieceJointe(path).catch((err: unknown) => console.error(err));
        });
        if (!locked) {
          this.actionButton(row, "courrier-panel-btn-small", "Retirer", () => this.applyRemovePieceJointe(file, path));
        }
      }
    }

    if (locked) {
      container.createDiv({ cls: "courrier-panel-pj-locked" }).setText("Liste figée — cette soumission a déjà été marquée comme envoyée.");
      return;
    }

    const addRow = container.createDiv({ cls: "courrier-panel-pj-add-row" });
    const input = addRow.createEl("input", { cls: "courrier-panel-field-input", attr: { type: "text", placeholder: "Chemin du fichier à joindre" } });
    this.actionButton(addRow, "courrier-panel-btn-small", "Ajouter", async () => {
      const path = input.value;
      if (!path.trim()) return;
      input.value = "";
      try { await this.applyAddPieceJointe(file, path); }
      catch (error) {
        if (!input.value) input.value = path;
        throw error;
      }
    });
  }

  async openPieceJointe(path: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await this.app.workspace.getLeaf(false).openFile(file);
  }

  async applyAddPieceJointe(file: TFile, path: string): Promise<void> {
    if (!path.trim()) return;
    await addPieceJointe(this.app, file, path);
  }

  async applyRemovePieceJointe(file: TFile, path: string): Promise<void> {
    await removePieceJointe(this.app, file, path);
  }

  async applyMarkAsSent(file: TFile, fm: CourrierFrontmatter, dates: { dateEnvoi?: string; dateRelance?: string } = {}): Promise<void> {
    const result = await markSubmissionAsSent(this.app, file, fm, dates);
    if (result.success) await this.render();
    else new Notice(result.message);
  }

  private renderSection(container: HTMLElement, title: string, buildBody: (body: HTMLElement) => void): void {
    const section = container.createDiv({ cls: "courrier-panel-section" });
    section.createDiv({ cls: "courrier-panel-section-title", text: title });
    const body = section.createDiv({ cls: "courrier-panel-section-body" });
    buildBody(body);
  }

  /** Champ texte simple (une ligne) éditable — écrit via `updateField`
   * (Lot 2) au `blur`. Utilisé pour le lieu d'envoi. */
  private renderTextField(container: HTMLElement, file: TFile, label: string, key: string, value: string): void {
    container.createDiv({ cls: "courrier-panel-field-label", text: label });
    const input = container.createEl("input", { cls: "courrier-panel-field-input", attr: { type: "text" } });
    this.bindField(input, file, key, value);
  }

  /** Champ multi-lignes éditable — écrit via `updateField` (Lot 2) au
   * `blur`, jamais à chaque frappe. Le panneau se réactualise déjà tout
   * seul sur `metadataCache.on('changed')` (voir `onOpen`), déclenché par
   * `updateField`/`processFrontMatter` : pas besoin de forcer un second
   * rendu ici, qui ferait perdre le focus en cours de saisie. */
  private renderEditableField(container: HTMLElement, file: TFile, label: string, key: string, value: string, rows = 3): void {
    container.createDiv({ cls: "courrier-panel-field-label", text: label });
    const textarea = container.createEl("textarea", { cls: "courrier-panel-field-textarea", attr: { rows } });
    this.bindField(textarea, file, key, value);
  }

  private bindField(input: PanelInput, file: TFile, key: string, value: string): void {
    input.value = value;
    input.addEventListener("blur", () => {
      if (this.replacingContent || input.value.trim() === input.defaultValue.trim()) return;
      this.saveField(key, input.value, file).catch((err: unknown) => console.error(err));
    });
  }

  async saveField(key: string, value: string, file = this.currentFile): Promise<void> {
    if (file) await updateField(this.app, file, key, value);
  }

  /** Formules d'appel/politesse (Lot 14A) — restaure l'insertion dans le
   * corps de l'original (reference/main.js lignes 465-491) : `FORMULES_APPEL`/
   * `FORMULES_POLITESSE` (portées au Lot 1, jamais utilisées avant ce
   * lot). Deux sélecteurs qui se réinitialisent après chaque insertion —
   * pas un choix persistant, juste une action ponctuelle. */
  private renderFormulesRow(container: HTMLElement, file: TFile, profile: ReturnType<typeof getLetterProfile>): void {
    const wrap = container.createDiv({ cls: "courrier-panel-formules" });

    const appelSelect = wrap.createEl("select", { cls: "courrier-panel-formule-select" });
    appelSelect.createEl("option", { value: "", text: "Formule d'appel…" });
    for (const formule of profile.salutations) appelSelect.createEl("option", { value: formule, text: formule });
    appelSelect.addEventListener("change", () => {
      if (!appelSelect.value) return;
      this.applyFormuleAppel(file, appelSelect.value)
        .then(() => {
          appelSelect.value = "";
        })
        .catch((err: unknown) => console.error(err));
    });

    const politesseSelect = wrap.createEl("select", { cls: "courrier-panel-formule-select" });
    politesseSelect.createEl("option", { value: "", text: "Formule de politesse…" });
    for (const formule of profile.closings) politesseSelect.createEl("option", { value: formule, text: formule });
    politesseSelect.addEventListener("change", () => {
      if (!politesseSelect.value) return;
      this.applyFormulePolitesse(file, politesseSelect.value)
        .then(() => {
          politesseSelect.value = "";
        })
        .catch((err: unknown) => console.error(err));
    });
  }

  async applyFormuleAppel(file: TFile, formule: string): Promise<void> {
    await insertFormuleAppel(this.app, file, formule);
  }

  async applyFormulePolitesse(file: TFile, formule: string): Promise<void> {
    await insertFormulePolitesse(this.app, file, formule);
  }

  private openEditInfoModal(): void {
    if (!this.currentFile) return;
    const file = this.currentFile;
    this.readFrontmatter(this.app, file)
      .then((fm) => new EditCourrierInfoModal(this.app, file, fm).open())
      .catch((err: unknown) => console.error(err));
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
  private actionButton(container: HTMLElement, cls: string, label: string, onClick: () => void | Promise<void>): HTMLElement {
    const btn = container.createEl("button", { cls, text: label });
    btn.addEventListener("click", () => {
      const result = onClick();
      if (result instanceof Promise) result.catch((err: unknown) => console.error(err));
    });
    return btn;
  }

  private summaryRow(container: HTMLElement, label: string, value: string): void {
    const row = container.createDiv({ cls: "courrier-panel-row" });
    row.createSpan({ cls: "courrier-panel-label", text: label });
    row.createSpan({ cls: "courrier-panel-value", text: value });
  }

  /** Sélecteur de statut (Lot 10) — remplace la ligne statique "Statut". Le
   * statut actuel est toujours ajouté aux options même s'il ne fait plus
   * partie de `STATUTS` (ancienne valeur conservée dans un courrier
   * existant, ex. "Traité") : on ne force jamais de changement de valeur
   * juste pour afficher le sélecteur. */
  private renderStatutRow(container: HTMLElement, currentStatut: string, packet = false): void {
    const row = container.createDiv({ cls: "courrier-panel-row" });
    row.createSpan({ cls: "courrier-panel-label", text: "Statut" });
    const select = row.createEl("select", { cls: "courrier-panel-statut-select" });
    const options = STATUTS.includes(currentStatut) ? STATUTS : [currentStatut, ...STATUTS];
    for (const statut of options) {
      if (packet && statut === "Envoyé" && currentStatut !== statut) continue;
      select.createEl("option", { value: statut, text: statut });
    }
    select.value = currentStatut;
    select.addEventListener("change", () => {
      this.changeStatut(select.value).catch((err: unknown) => console.error(err));
    });
  }

  private async changeStatut(statut: string): Promise<void> {
    if (!this.currentFile) return;
    const result = await updateStatut(this.app, this.currentFile, statut);
    if (result.success) await this.render();
  }

  /** Bloc relance (Lot 10) — remplace la ligne statique "Prochaine
   * relance". Toujours visible (même sans relance active), avec un bouton
   * "Définir une relance" ; "Supprimer la relance" n'apparaît que si une
   * relance existe déjà (contrainte explicite de ce lot). */
  private renderRelanceSection(container: HTMLElement, relance: string): void {
    const section = container.createDiv({ cls: "courrier-panel-relance" });
    section.createDiv({ cls: "courrier-panel-label", text: "Prochaine relance" });
    const row = section.createDiv({ cls: "courrier-panel-relance-row" });
    row.createSpan({ cls: "courrier-panel-value", text: relance || "Aucune" });
    const dateInput = row.createEl("input", { cls: "courrier-panel-relance-input", attr: { type: "date" } });
    dateInput.value = relance;
    this.actionButton(row, "courrier-panel-btn-small", "Définir une relance", () => this.applyRelance(dateInput.value));
    if (relance) {
      this.actionButton(row, "courrier-panel-btn-small", "Supprimer la relance", () => {
        dateInput.value = relance;
        return this.applyClearRelance();
      });
    }
  }

  private async applyRelance(date: string): Promise<void> {
    if (!this.currentFile || !date) return;
    const result = await setRelance(this.app, this.currentFile, date);
    if (result.success) await this.render();
  }

  private async applyClearRelance(): Promise<void> {
    if (!this.currentFile) return;
    const result = await clearRelance(this.app, this.currentFile);
    if (result.success) await this.render();
  }

  private async openCurrentFile(): Promise<void> {
    if (!this.currentFile) return;
    await this.app.workspace.getLeaf(false).openFile(this.currentFile);
  }

  private async exportDocx(): Promise<void> {
    if (!this.currentFile) return;
    await exportCourrierDocx(this.app, this.plugin.settings, this.currentFile);
  }

  private async printPdf(): Promise<void> {
    if (!this.currentFile) return;
    await printCourrier(this.app, this.plugin.settings, this.currentFile);
  }

  private openNewCourrierModal(): void {
    new NewCourrierModal(this.app, this.plugin).open();
  }
}

/** Révèle le panneau Courrier, en réutilisant une feuille déjà ouverte
 * plutôt que d'en créer une nouvelle à chaque appel — port fidèle de
 * `activateView` (reference/main.js lignes 1101-1105). Extraite en
 * fonction autonome (pas une méthode de `CourrierPlugin`) pour rester
 * testable avec un simple `app` sans instancier tout le plugin. */
export async function activateCourrierPanel(app: App): Promise<void> {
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
