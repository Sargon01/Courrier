import { ItemView, type App, type TFile, type WorkspaceLeaf } from "obsidian";
import { STATUTS, TEMPLATES } from "../constants.js";
import { buildCourrierIndex, isOverdue, type CourrierIndexRow } from "../services/courrier-index.js";
import { clearRelance, setRelance, updateStatut } from "../services/courrier-suivi.js";
import { NewCourrierModal } from "../modals/new-courrier-modal.js";
import { buildCourrierDashboardSummary, filterCourrierDashboardRows, type CourrierDashboardFilter } from "../services/courrier-dashboard.js";
import type { ChronoHost } from "../services/chrono.js";
import type { TemplateKey } from "../types.js";
import { courrierMainViewType, renderCourrierNavigation } from "./courrier-navigation.js";

export const VIEW_TYPE_COURRIER_REGISTRE = "courrier-registre-view";

type SortKey = "date" | "relance";

/** Registre des courriers (Lot 9) — reconstruit `CourrierRegistreView`
 * (reference/main.js lignes 624-815), simplifié au périmètre explicite de
 * ce lot : recherche/filtre/tri (date, relance) et ouverture, sans kanban,
 * sans publipostage, sans édition inline du statut par ligne. `ChronoHost`
 * (Lot 3) réutilisé comme type d'hôte — même pattern que le panneau
 * (Lot 7) et la modale de création (Lot 8), pour servir d'hôte à
 * `NewCourrierModal` sans introduire de nouveau type. */
export class CourrierRegistreView extends ItemView {
  private plugin: ChronoHost;
  private rows: CourrierIndexRow[] = [];
  private filterText = "";
  private filterStatut = "";
  private filterModele = "";
  private dashboardFilter: CourrierDashboardFilter = "all";
  private sortKey: SortKey = "date";
  private sortDir: 1 | -1 = -1;
  private tableContainer: HTMLElement | null = null;
  /** Chemin du fichier dont la cellule relance est actuellement en édition
   * inline (Lot 10) — au plus une ligne à la fois, jamais persisté au-delà
   * du rendu courant. `null` = aucune édition en cours. */
  private editingRelanceFor: string | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: ChronoHost) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_COURRIER_REGISTRE;
  }

  getDisplayText(): string {
    return "Registre des courriers";
  }

  getIcon(): string {
    return "list";
  }

  async onOpen(): Promise<void> {
    // Un rafraîchissement complet de l'index à chaque événement pertinent
    // (création/modification/renommage/suppression), jamais à chaque
    // interaction de recherche/tri/filtre — voir `buildCourrierIndex`
    // (services/courrier-index.ts) et `getFilteredSortedRows` ci-dessous,
    // qui ne fait que filtrer/trier `this.rows` déjà construit, sans
    // jamais retoucher au coffre. `registerEvent` : désabonnement
    // automatique à la fermeture, aucune fuite possible.
    this.registerEvent(this.app.vault.on("create", () => this.refresh()));
    this.registerEvent(this.app.vault.on("rename", () => this.refresh()));
    this.registerEvent(this.app.vault.on("delete", () => this.refresh()));
    this.registerEvent(this.app.metadataCache.on("changed", () => this.refresh()));
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    this.rows = buildCourrierIndex(this.app, this.plugin.settings);
    this.render();
  }

  private render(): void {
    const container = this.contentEl;
    container.empty();
    container.addClass("courrier-registre");
    renderCourrierNavigation(container, {
      active: "registre",
      onNavigate: (target) => {
        if (target !== "registre") void this.leaf.setViewState({ type: courrierMainViewType(target), active: true });
      },
    });
    this.renderDashboard(container);

    const toolbar = container.createDiv({ cls: "courrier-registre-toolbar" });
    this.actionButton(toolbar, "courrier-registre-btn mod-cta", "Nouveau courrier", () => this.openNewCourrierModal());
    this.actionButton(toolbar, "courrier-registre-btn", "Actualiser", () => this.refresh());

    const searchInput = toolbar.createEl("input", {
      cls: "courrier-registre-search",
      attr: { type: "text", placeholder: "Rechercher (destinataire, objet, référence)…" },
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
      this.dashboardFilter = "all";
      this.filterStatut = statutSelect.value;
      this.render();
    });

    const modeleSelect = toolbar.createEl("select", { cls: "courrier-registre-select" });
    modeleSelect.createEl("option", { value: "", text: "Tous types" });
    for (const key of Object.keys(TEMPLATES) as TemplateKey[]) modeleSelect.createEl("option", { value: key, text: TEMPLATES[key].label });
    modeleSelect.value = this.filterModele;
    modeleSelect.addEventListener("change", () => {
      this.filterModele = modeleSelect.value;
      this.renderTable();
    });

    this.tableContainer = container.createDiv({ cls: "courrier-registre-body" });
    this.renderTable();
  }

  private getFilteredSortedRows(): CourrierIndexRow[] {
    let rows = filterCourrierDashboardRows(this.rows, this.dashboardFilter);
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

  private renderDashboard(container: HTMLElement): void {
    const summary = buildCourrierDashboardSummary(this.rows);
    const dashboard = container.createDiv({ cls: "courrier-registre-dashboard" });
    dashboard.createDiv({ cls: "courrier-registre-dashboard-title", text: "Vue d’ensemble" });
    const items = dashboard.createDiv({ cls: "courrier-registre-dashboard-items" });
    const cards: Array<{ filter: CourrierDashboardFilter; label: string; value: number }> = [
      { filter: "all", label: "Tous", value: summary.total },
      { filter: "to-send", label: "À envoyer", value: summary.toSend },
      { filter: "waiting", label: "En attente", value: summary.waiting },
      { filter: "overdue", label: "Relances en retard", value: summary.overdue },
      { filter: "incomplete", label: "Incomplets", value: summary.incomplete },
    ];

    for (const card of cards) {
      const button = items.createEl("button", {
        cls: `courrier-registre-dashboard-card${card.filter === "overdue" && card.value > 0 ? " is-alert" : ""}${this.dashboardFilter === card.filter ? " is-active" : ""}`,
        attr: { type: "button", "aria-pressed": this.dashboardFilter === card.filter ? "true" : "false" },
      });
      button.createSpan({ cls: "courrier-registre-dashboard-value", text: String(card.value) });
      button.createSpan({ cls: "courrier-registre-dashboard-label", text: card.label });
      button.addEventListener("click", () => {
        this.dashboardFilter = card.filter;
        this.filterStatut = "";
        this.render();
      });
    }
  }

  private renderTable(): void {
    const container = this.tableContainer;
    if (!container) return;
    container.empty();

    if (this.rows.length === 0) {
      container.createDiv({ cls: "courrier-registre-empty" }).setText("Aucun courrier détecté dans le coffre.");
      return;
    }

    const rows = this.getFilteredSortedRows();
    if (rows.length === 0) {
      container.createDiv({ cls: "courrier-registre-empty" }).setText("Aucun courrier ne correspond aux filtres.");
      return;
    }

    const table = container.createEl("table", { cls: "courrier-registre-table" });
    const thead = table.createEl("thead");
    const headRow = thead.createEl("tr");
    this.sortableHeader(headRow, "Date", "date");
    headRow.createEl("th", { text: "Destinataire" });
    headRow.createEl("th", { text: "Objet" });
    headRow.createEl("th", { text: "Référence" });
    headRow.createEl("th", { text: "Type" });
    headRow.createEl("th", { text: "Statut" });
    this.sortableHeader(headRow, "Relance", "relance");
    headRow.createEl("th", { text: "" });

    const tbody = table.createEl("tbody");
    for (const row of rows) {
      const tr = tbody.createEl("tr", { cls: "courrier-registre-row", attr: { title: row.file.path } });
      if (isOverdue(row)) tr.addClass("courrier-registre-row-late");
      if (row.incomplete) tr.addClass("courrier-registre-row-incomplete");

      tr.createEl("td", { text: row.date || "—" });
      tr.createEl("td", { text: row.destinataire || "—" });
      tr.createEl("td", { text: row.objet || "—" });
      tr.createEl("td", { text: row.ref || "—" });
      tr.createEl("td", { text: row.modeleLabel });
      this.renderStatutCell(tr.createEl("td"), row);
      this.renderRelanceCell(tr.createEl("td"), row);

      const actionsTd = tr.createEl("td");
      this.actionButton(actionsTd, "courrier-registre-open-btn", "Ouvrir", () => this.openFile(row.file));

      // Bouton ou double-clic, comme demandé : les deux ouvrent le même
      // fichier, par la même méthode (aucune logique dupliquée).
      tr.addEventListener("dblclick", () => {
        this.openFile(row.file).catch((err: unknown) => console.error(err));
      });
    }
  }

  /** Statut : sélecteur inline par ligne (Lot 10) — pas d'édition en masse,
   * une seule ligne à la fois, comme demandé. La valeur actuelle est
   * toujours ajoutée aux options même si elle ne fait plus partie de
   * `STATUTS` (ancienne valeur conservée dans un courrier existant). */
  private renderStatutCell(td: HTMLElement, row: CourrierIndexRow): void {
    const select = td.createEl("select", { cls: "courrier-registre-statut-select" });
    const options = STATUTS.includes(row.statut) ? STATUTS : [row.statut, ...STATUTS];
    for (const statut of options) select.createEl("option", { value: statut, text: statut });
    select.value = row.statut;
    select.addEventListener("click", (evt: MouseEvent) => evt.stopPropagation());
    select.addEventListener("change", (evt: Event) => {
      evt.stopPropagation();
      this.applyStatut(row.file, select.value).catch((err: unknown) => console.error(err));
    });
  }

  private async applyStatut(file: TFile, statut: string): Promise<void> {
    const result = await updateStatut(this.app, file, statut);
    if (result.success) await this.refresh();
  }

  /** Relance : affichage statique cliquable, édition inline légère à la
   * demande (Lot 10) — jamais de champ de saisie visible par défaut, pas de
   * glisser-déposer, pas de tableau surchargé. */
  private renderRelanceCell(td: HTMLElement, row: CourrierIndexRow): void {
    if (this.editingRelanceFor === row.file.path) {
      const wrap = td.createDiv({ cls: "courrier-registre-relance-edit" });
      const dateInput = wrap.createEl("input", { cls: "courrier-registre-relance-input", attr: { type: "date" } });
      dateInput.value = row.relance;
      dateInput.addEventListener("click", (evt: MouseEvent) => evt.stopPropagation());
      this.actionButton(wrap, "courrier-registre-mini-btn", "OK", () => this.applyRelance(row.file, dateInput.value));
      if (row.relance) {
        this.actionButton(wrap, "courrier-registre-mini-btn", "✕", () => this.applyClearRelance(row.file));
      }
      return;
    }

    const span = td.createSpan({ cls: "courrier-registre-relance-editable", text: row.relance || "—" });
    span.addEventListener("click", (evt: MouseEvent) => {
      evt.stopPropagation();
      this.editingRelanceFor = row.file.path;
      this.renderTable();
    });
  }

  private async applyRelance(file: TFile, date: string): Promise<void> {
    if (!date) return;
    const result = await setRelance(this.app, file, date);
    this.editingRelanceFor = null;
    if (result.success) await this.refresh();
    else this.renderTable();
  }

  private async applyClearRelance(file: TFile): Promise<void> {
    const result = await clearRelance(this.app, file);
    this.editingRelanceFor = null;
    if (result.success) await this.refresh();
    else this.renderTable();
  }

  private sortableHeader(row: HTMLElement, label: string, key: SortKey): void {
    const th = row.createEl("th", { cls: "courrier-registre-sortable", text: label + (this.sortKey === key ? (this.sortDir === 1 ? " ▲" : " ▼") : "") });
    th.addEventListener("click", () => {
      if (this.sortKey === key) this.sortDir = this.sortDir === 1 ? -1 : 1;
      else {
        this.sortKey = key;
        this.sortDir = -1;
      }
      this.renderTable();
    });
  }

  private actionButton(container: HTMLElement, cls: string, label: string, onClick: () => void | Promise<void>): HTMLElement {
    const btn = container.createEl("button", { cls, text: label });
    btn.addEventListener("click", (evt: MouseEvent) => {
      evt.stopPropagation();
      const result = onClick();
      if (result instanceof Promise) result.catch((err: unknown) => console.error(err));
    });
    return btn;
  }

  private async openFile(file: TFile): Promise<void> {
    await this.app.workspace.getLeaf(false).openFile(file);
  }

  private openNewCourrierModal(): void {
    new NewCourrierModal(this.app, this.plugin).open();
  }
}

/** Révèle le registre, dans un nouvel onglet — port fidèle de
 * `activateRegistre` (reference/main.js lignes 1107-1111) : réutilise une
 * feuille déjà ouverte plutôt que d'en créer une nouvelle (aucun doublon
 * de vue), comme `activateCourrierPanel` (Lot 7), mais avec `getLeaf('tab')`
 * plutôt que `getRightLeaf(false)` — même différence que l'original entre
 * le panneau (barre latérale) et le registre (onglet). */
export async function activateCourrierRegistre(app: App): Promise<void> {
  const { workspace } = app;
  let leaf = workspace.getLeavesOfType(VIEW_TYPE_COURRIER_REGISTRE)[0];
  if (!leaf) {
    leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE_COURRIER_REGISTRE, active: true });
  }
  await workspace.revealLeaf(leaf);
}
