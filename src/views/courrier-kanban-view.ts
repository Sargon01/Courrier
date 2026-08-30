import { ItemView, type App, type TFile, type WorkspaceLeaf } from "obsidian";
import { STATUTS } from "../constants.js";
import { buildCourrierIndex, isOverdue, type CourrierIndexRow } from "../services/courrier-index.js";
import { updateStatut } from "../services/courrier-suivi.js";
import { NewCourrierModal } from "../modals/new-courrier-modal.js";
import type { ChronoHost } from "../services/chrono.js";
import { courrierMainViewType, renderCourrierNavigation } from "./courrier-navigation.js";

export const VIEW_TYPE_COURRIER_KANBAN = "courrier-kanban-view";

/** Kanban des courriers (Lot 11) — une colonne par statut (`STATUTS`,
 * Lot 10), glisser-déposer entre colonnes pour changer de statut.
 * Réutilise intégralement `buildCourrierIndex` (Lot 9, jamais modifié :
 * même index que le registre, aucune logique d'indexation dupliquée) et
 * `updateStatut` (Lot 10, service central de suivi : seul point d'écriture
 * du statut, ici comme dans le panneau et le registre). Volontairement
 * sans statistiques, sans sous-tâches, sans historique complet — contrainte
 * explicite de ce lot. `ChronoHost` réutilisé comme type d'hôte, même
 * pattern que le panneau (Lot 7) et le registre (Lot 9), pour servir
 * d'hôte à `NewCourrierModal` sans introduire un nouveau type. */
export class CourrierKanbanView extends ItemView {
  private plugin: ChronoHost;
  private rows: CourrierIndexRow[] = [];
  private boardContainer: HTMLElement | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: ChronoHost) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_COURRIER_KANBAN;
  }

  getDisplayText(): string {
    return "Kanban des courriers";
  }

  getIcon(): string {
    return "columns";
  }

  async onOpen(): Promise<void> {
    // Mêmes 4 événements que le registre (Lot 9) : un rafraîchissement
    // complet de l'index à chaque événement pertinent
    // (création/modification/renommage/suppression) — un changement de
    // statut écrit via `updateStatut` (panneau, registre, ou ce kanban lui-
    // même) déclenche `metadataCache.on('changed')`, donc rafraîchit aussi
    // ce kanban sans logique dédiée supplémentaire. `registerEvent` :
    // désabonnement automatique à la fermeture, aucune fuite possible.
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
    container.addClass("courrier-kanban");
    renderCourrierNavigation(container, {
      active: "kanban",
      onNavigate: (target) => {
        if (target !== "kanban") void this.leaf.setViewState({ type: courrierMainViewType(target), active: true });
      },
    });

    const toolbar = container.createDiv({ cls: "courrier-kanban-toolbar" });
    this.actionButton(toolbar, "courrier-kanban-btn mod-cta", "Nouveau courrier", () => this.openNewCourrierModal());
    this.actionButton(toolbar, "courrier-kanban-btn", "Actualiser", () => this.refresh());

    if (this.rows.length === 0) {
      container.createDiv({ cls: "courrier-kanban-empty" }).setText("Aucun courrier détecté dans le coffre.");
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
  private computeDuplicateKeys(): Set<string> {
    const counts = new Map<string, number>();
    for (const row of this.rows) {
      const key = `${row.destinataire}|${row.objet}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const duplicates = new Set<string>();
    for (const [key, count] of counts) {
      if (count > 1) duplicates.add(key);
    }
    return duplicates;
  }

  private renderColumn(board: HTMLElement, statut: string, duplicateKeys: Set<string>): void {
    const column = board.createDiv({ cls: "courrier-kanban-column" });
    const rowsForColumn = this.rows.filter((r) => r.statut === statut);

    column.createDiv({ cls: "courrier-kanban-column-header" }).setText(`${statut} (${rowsForColumn.length})`);

    const body = column.createDiv({ cls: "courrier-kanban-column-body" });
    body.addEventListener("dragover", (evt: DragEvent) => {
      evt.preventDefault();
    });
    body.addEventListener("drop", (evt: DragEvent) => {
      evt.preventDefault();
      const path = evt.dataTransfer?.getData("text/plain");
      if (!path) return;
      this.handleDrop(path, statut).catch((err: unknown) => console.error(err));
    });

    if (rowsForColumn.length === 0) {
      // Restaure l'indication d'origine (reference/main.js, `renderKanban` :
      // `if (items.length === 0) col.createDiv({ cls: 'courrier-empty', text: '—' })`),
      // perdue au Lot 11 — une colonne vide silencieuse se lit comme un
      // kanban cassé plutôt que comme un kanban simplement sans courrier
      // dans ce statut (voir AUDIT-FIDELITE.md §3/§Corrections).
      body.createDiv({ cls: "courrier-kanban-column-empty" }).setText("Aucun courrier");
      return;
    }

    for (const row of rowsForColumn) {
      this.renderCard(body, row, duplicateKeys);
    }
  }

  private renderCard(body: HTMLElement, row: CourrierIndexRow, duplicateKeys: Set<string>): void {
    const late = isOverdue(row);
    const card = body.createDiv({ cls: "courrier-kanban-card", attr: { draggable: "true", title: row.file.path } });
    if (row.incomplete) card.addClass("courrier-kanban-card-incomplete");
    if (late) card.addClass("courrier-kanban-card-late");

    card.addEventListener("dragstart", (evt: DragEvent) => {
      evt.dataTransfer?.setData("text/plain", row.file.path);
    });
    card.addEventListener("dblclick", () => {
      this.openFile(row.file).catch((err: unknown) => console.error(err));
    });

    card.createDiv({ cls: "courrier-kanban-card-destinataire", text: row.destinataire || "—" });
    card.createDiv({ cls: "courrier-kanban-card-objet", text: row.objet || "—" });

    const meta = card.createDiv({ cls: "courrier-kanban-card-meta" });
    if (row.date) meta.createSpan({ cls: "courrier-kanban-card-date", text: row.date });
    if (row.ref) meta.createSpan({ cls: "courrier-kanban-card-ref", text: row.ref });
    if (row.relance) {
      meta.createSpan({ cls: late ? "courrier-kanban-card-relance-late" : "courrier-kanban-card-relance", text: late ? `⚠ ${row.relance}` : row.relance });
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
  private async handleDrop(path: string, statut: string): Promise<void> {
    const file = this.rows.find((r) => r.file.path === path)?.file;
    if (!file) return;
    const result = await updateStatut(this.app, file, statut);
    if (result.success) await this.refresh();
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

/** Révèle le kanban, dans un nouvel onglet, en réutilisant une feuille déjà
 * ouverte plutôt que d'en créer une nouvelle — même pattern que le
 * registre (Lot 9) : une seule vue Kanban ouverte à la fois. */
export async function activateCourrierKanban(app: App): Promise<void> {
  const { workspace } = app;
  let leaf = workspace.getLeavesOfType(VIEW_TYPE_COURRIER_KANBAN)[0];
  if (!leaf) {
    leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE_COURRIER_KANBAN, active: true });
  }
  await workspace.revealLeaf(leaf);
}
