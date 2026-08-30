import { ItemView, Notice, TFile, type App, type WorkspaceLeaf } from "obsidian";
import { CONTACT_FIELDS } from "../constants.js";
import { ensureContactsFolder, getContactsFromFolder, saveContactToFile, updateContactFile, deleteContactFile } from "../services/contacts.js";
import { ContactModal } from "../modals/contact-modal.js";
import { ConfirmModal } from "../modals/confirm-modal.js";
import type { Contact, CourrierSettings } from "../types.js";
import { courrierMainViewType, renderCourrierNavigation } from "./courrier-navigation.js";

export const VIEW_TYPE_COURRIER_CONTACTS = "courrier-contacts-view";

/** Hôte minimal dont cette vue a besoin — même pattern que `ChronoHost`
 * (Lot 3) et `CourrierPanelHost` (Lot 7) : un sous-ensemble du plugin,
 * jamais la classe `Plugin` concrète, pour rester testable sans
 * instancier tout le plugin. */
export interface ContactsHost {
  settings: CourrierSettings;
}

/** Carnet d'adresses (Lot 12) — reconstruit `CourrierContactsView`
 * (reference/main.js, voir INVENTORY.md §119-123), volontairement réduit :
 * liste simple avec recherche, sans filtre par tag/étiquette (le champ
 * `tags` de l'original est remplacé par `notes`, un champ libre — voir
 * `CONTACT_FIELDS`, constants.ts). Réutilise intégralement les helpers du
 * Lot 3 (`ensureContactsFolder`, `getContactsFromFolder`,
 * `saveContactToFile`, `updateContactFile`) plus `deleteContactFile`
 * (nouveau à ce lot) — aucune logique de lecture/écriture de contact
 * dupliquée ici, cette vue ne fait qu'orchestrer leur appel et le rendu. */
export class CourrierContactsView extends ItemView {
  private plugin: ContactsHost;
  private contacts: Contact[] = [];
  private filterText = "";
  private listContainer: HTMLElement | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: ContactsHost) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_COURRIER_CONTACTS;
  }

  getDisplayText(): string {
    return "Carnet d'adresses";
  }

  getIcon(): string {
    return "users";
  }

  async onOpen(): Promise<void> {
    this.registerEvent(this.app.vault.on("create", () => this.refresh()));
    this.registerEvent(this.app.vault.on("rename", () => this.refresh()));
    this.registerEvent(this.app.vault.on("delete", () => this.refresh()));
    this.registerEvent(this.app.metadataCache.on("changed", () => this.refresh()));

    this.render();

    // `ensureContactsFolder` appelée ici, et nulle part ailleurs (voir
    // contacts.ts) : le dossier des contacts n'est créé qu'à l'ouverture
    // réelle de cette vue — jamais au chargement du plugin (contrainte
    // explicite de ce lot).
    try {
      await ensureContactsFolder(this.app, this.plugin.settings);
      await this.refresh();
    } catch (error: unknown) {
      this.contacts = [];
      this.render();
      console.error("Courrier: impossible d'initialiser le carnet d'adresses", error);
      const detail = error instanceof Error ? error.message : String(error);
      new Notice(`Impossible d'initialiser le carnet d'adresses : ${detail}`);
    }
  }

  private async refresh(): Promise<void> {
    this.contacts = getContactsFromFolder(this.app, this.plugin.settings);
    this.render();
  }

  private render(): void {
    const container = this.contentEl;
    container.empty();
    container.addClass("courrier-contacts");
    renderCourrierNavigation(container, {
      active: "contacts",
      onNavigate: (target) => {
        if (target !== "contacts") void this.leaf.setViewState({ type: courrierMainViewType(target), active: true });
      },
    });

    const toolbar = container.createDiv({ cls: "courrier-contacts-toolbar" });
    this.actionButton(toolbar, "courrier-contacts-btn mod-cta", "Nouveau contact", () => this.openCreateModal());

    const searchInput = toolbar.createEl("input", {
      cls: "courrier-contacts-search",
      attr: { type: "text", placeholder: "Rechercher un contact…" },
    });
    searchInput.value = this.filterText;
    searchInput.addEventListener("input", () => {
      this.filterText = searchInput.value;
      this.renderList();
    });

    this.listContainer = container.createDiv({ cls: "courrier-contacts-list" });
    this.renderList();
  }

  private getFilteredContacts(): Contact[] {
    if (!this.filterText) return this.contacts;
    const q = this.filterText.toLowerCase();
    return this.contacts.filter((contact) =>
      Object.entries(contact).some(([key, value]) => key !== "_filePath" && typeof value === "string" && value.toLowerCase().includes(q))
    );
  }

  private renderList(): void {
    const container = this.listContainer;
    if (!container) return;
    container.empty();

    if (this.contacts.length === 0) {
      container.createDiv({ cls: "courrier-contacts-empty" }).setText("Aucun contact enregistré.");
      return;
    }

    const contacts = this.getFilteredContacts();
    if (contacts.length === 0) {
      container.createDiv({ cls: "courrier-contacts-empty" }).setText("Aucun contact ne correspond à la recherche.");
      return;
    }

    for (const contact of contacts) {
      this.renderItem(container, contact);
    }
  }

  private isIncomplete(contact: Contact): boolean {
    return CONTACT_FIELDS.some((field) => {
      if (!field.required) return false;
      const value = contact[field.key];
      return typeof value !== "string" || value.trim() === "";
    });
  }

  private renderItem(container: HTMLElement, contact: Contact): void {
    const nom = typeof contact.nom === "string" ? contact.nom : "";
    const prenom = typeof contact.prenom === "string" ? contact.prenom : "";
    const organisation = typeof contact.organisation === "string" ? contact.organisation : "";
    const ville = typeof contact.ville === "string" ? contact.ville : "";

    const item = container.createDiv({ cls: "courrier-contacts-item" });
    if (this.isIncomplete(contact)) item.addClass("courrier-contacts-item-incomplete");

    const identity = item.createDiv({ cls: "courrier-contacts-item-identity" });
    identity.createSpan({ cls: "courrier-contacts-item-nom", text: [prenom, nom].filter(Boolean).join(" ") || "—" });
    if (organisation) identity.createSpan({ cls: "courrier-contacts-item-organisation", text: organisation });

    if (ville) item.createDiv({ cls: "courrier-contacts-item-ville", text: ville });

    const actions = item.createDiv({ cls: "courrier-contacts-item-actions" });
    this.actionButton(actions, "courrier-contacts-item-btn", "Ouvrir", () => this.openContactFile(contact));
    this.actionButton(actions, "courrier-contacts-item-btn", "Modifier", () => this.openEditModal(contact));
    this.actionButton(actions, "courrier-contacts-item-btn courrier-contacts-item-btn-danger", "Supprimer", () => this.confirmDelete(contact));
  }

  private resolveFile(contact: Contact): TFile | null {
    if (!contact._filePath) return null;
    const file = this.app.vault.getAbstractFileByPath(contact._filePath);
    return file instanceof TFile ? file : null;
  }

  private async openContactFile(contact: Contact): Promise<void> {
    const file = this.resolveFile(contact);
    if (!file) return;
    await this.app.workspace.getLeaf(false).openFile(file);
  }

  private openCreateModal(): void {
    new ContactModal(this.app, null, (created) => this.createContact(created)).open();
  }

  private openEditModal(contact: Contact): void {
    const file = this.resolveFile(contact);
    if (!file) return;
    new ContactModal(this.app, contact, (updated) => this.editContact(file, updated)).open();
  }

  private confirmDelete(contact: Contact): void {
    const file = this.resolveFile(contact);
    if (!file) return;
    const nom = typeof contact.nom === "string" && contact.nom ? contact.nom : "ce contact";
    new ConfirmModal(this.app, `Supprimer définitivement ${nom} ?`, "Supprimer", () => this.removeContact(file)).open();
  }

  /** Les trois méthodes suivantes sont le point d'entrée réel des actions
   * (créer/modifier/supprimer) — extraites des callbacks des modales pour
   * rester appelables directement depuis les tests, même convention que
   * `applyStatut`/`applyRelance` (registre et panneau, Lots 10-11) : le
   * vrai gestionnaire de clic encapsule une promesse qui ne peut plus être
   * attendue depuis son retour une fois branché sur un événement DOM. */
  private async createContact(contact: Contact): Promise<void> {
    try {
      const file = await saveContactToFile(this.app, this.plugin.settings, contact);
      const created: Contact = { ...contact, _filePath: file.path };
      this.contacts = [
        ...this.contacts.filter((existing) => existing._filePath !== file.path),
        created,
      ];
      this.renderList();
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : String(error);
      new Notice(`Impossible de créer le contact : ${detail}`);
      console.error("Courrier: impossible de créer le contact", error);
      throw error;
    }
  }

  private async editContact(file: TFile, contact: Contact): Promise<void> {
    await updateContactFile(this.app, file, contact);
    await this.refresh();
  }

  private async removeContact(file: TFile): Promise<void> {
    await deleteContactFile(this.app, file);
    await this.refresh();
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
}

/** Révèle le carnet d'adresses, dans un nouvel onglet, en réutilisant une
 * feuille déjà ouverte plutôt que d'en créer une nouvelle — même pattern
 * que le registre (Lot 9) et le kanban (Lot 11) : une seule vue Contacts
 * ouverte à la fois. */
export async function activateCourrierContacts(app: App): Promise<void> {
  const { workspace } = app;
  let leaf = workspace.getLeavesOfType(VIEW_TYPE_COURRIER_CONTACTS)[0];
  if (!leaf) {
    leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE_COURRIER_CONTACTS, active: true });
  }
  await workspace.revealLeaf(leaf);
}
