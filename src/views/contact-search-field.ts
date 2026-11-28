import { TFile, type App } from "obsidian";
import { getContactsFromFolder, saveContactToFile, updateContactFile } from "../services/contacts.js";
import { getSuiviField, setSuiviField, updateField } from "../utils/frontmatter.js";
import { buildContactBlock, contactLabel } from "../utils/contact-format.js";
import { ContactModal } from "../modals/contact-modal.js";
import { resolveLetterLocale } from "../services/letter-locale.js";
import type { Contact, CourrierFrontmatter, CourrierSettings, LetterLocale } from "../types.js";

/** Champ expéditeur/destinataire avec recherche de contact en direct
 * (Lot 14) — restaure `buildContactSearchBlock` de l'original
 * (reference/main.js lignes 284-362, voir AUDIT-FIDELITE.md), adapté aux
 * contacts du Lot 12 : recherche en direct (n'importe quelle valeur de la
 * fiche, insensible à la casse, 6 résultats maximum), clic pour remplir le
 * champ ET enregistrer un lien (`suivi.{fieldKey}_linked_path`, réutilise
 * `getSuiviField`/`setSuiviField`, Lot 2, aucune logique dupliquée).
 *
 * Créer/mettre à jour un contact reste toujours une action explicite
 * (bouton dédié) — jamais automatique : remplir le champ ne crée ni ne
 * modifie de contact tout seul, et inversement, créer/mettre à jour un
 * contact ne touche jamais le champ du courrier. Chaque écriture (champ,
 * lien, contact) est une méthode publique séparée, appelable directement
 * depuis les tests — même convention que `courrier-suivi.ts`. */
export class ContactSearchField {
  private app: App;
  private file: TFile;
  private settings: CourrierSettings;
  private fieldKey: "expediteur" | "destinataire";
  private linkedPath: string;
  private textarea: HTMLTextAreaElement | null = null;
  private search: HTMLInputElement | null = null;
  private resultsEl: HTMLElement | null = null;
  private updateRowEl: HTMLElement | null = null;
  private locale: LetterLocale;

  constructor(app: App, file: TFile, settings: CourrierSettings,
    fieldKey: "expediteur" | "destinataire", fm: CourrierFrontmatter, localeValue?: unknown,
    private canSaveOnBlur = () => true,
  ) {
    this.app = app;
    this.file = file;
    this.settings = settings;
    this.fieldKey = fieldKey;
    this.locale = resolveLetterLocale(localeValue);
    const linked = getSuiviField(fm, `${fieldKey}_linked_path`);
    this.linkedPath = typeof linked === "string" ? linked : "";
  }

  render(container: HTMLElement, value: string): void {
    const searchRow = container.createDiv({ cls: "courrier-panel-contact-search-row" });
    const search = searchRow.createEl("input", { cls: "courrier-panel-contact-search", attr: { type: "text", placeholder: "Rechercher un contact…" } });
    search.addEventListener("input", () => this.renderResults(search.value));
    this.search = search;
    this.actionButton(searchRow, "courrier-panel-btn-small", "Nouveau contact", () => this.openCreateContactModal());

    this.resultsEl = container.createDiv({ cls: "courrier-panel-contact-results" });

    const textarea = container.createEl("textarea", { cls: "courrier-panel-field-textarea", attr: { rows: 3 } });
    textarea.value = value;
    textarea.addEventListener("blur", () => {
      if (!this.canSaveOnBlur() || textarea.value.trim() === textarea.defaultValue.trim()) return;
      this.saveField(textarea.value).catch((err: unknown) => console.error(err));
    });
    this.textarea = textarea;

    this.updateRowEl = container.createDiv({ cls: "courrier-panel-contact-update-row" });
    this.renderUpdateButton();
  }

  private renderUpdateButton(): void {
    if (!this.updateRowEl) return;
    this.updateRowEl.empty();
    if (!this.linkedPath) return;
    this.actionButton(this.updateRowEl, "courrier-panel-btn-small", "Mettre à jour le contact lié", () => this.openUpdateLinkedContactModal());
  }

  private renderResults(query: string): void {
    if (!this.resultsEl) return;
    this.resultsEl.empty();
    if (!query.trim()) return;
    for (const contact of this.filterContacts(query)) {
      const item = this.resultsEl.createDiv({ cls: "courrier-panel-contact-result" });
      item.setText(contactLabel(contact));
      item.addEventListener("click", () => {
        this.pickContact(contact).catch((err: unknown) => console.error(err));
      });
    }
  }

  /** Filtre les contacts sur n'importe quelle valeur de la fiche —
   * extraite en méthode pure (pas de DOM) pour rester testable
   * directement, même règle de correspondance que le carnet d'adresses
   * (Lot 12) et l'original (6 résultats maximum). */
  filterContacts(query: string): Contact[] {
    const q = query.toLowerCase();
    const contacts = getContactsFromFolder(this.app, this.settings);
    return contacts
      .filter((contact) => Object.entries(contact).some(([key, val]) => key !== "_filePath" && typeof val === "string" && val.toLowerCase().includes(q)))
      .slice(0, 6);
  }

  /** Remplit le champ à partir d'un contact choisi dans les résultats, et
   * enregistre le lien vers ce contact (pour le bouton "Mettre à jour").
   * Contrairement à la modale de création (Lot 12), un courrier existant
   * peut porter ce lien : il ne sert qu'à proposer une mise à jour
   * explicite plus tard, jamais à re-synchroniser quoi que ce soit tout
   * seul — si le contact disparaît, le champ (déjà une copie de texte)
   * reste intact. */
  async pickContact(contact: Contact): Promise<void> {
    const value = buildContactBlock(contact, this.locale);
    if (this.search) this.search.value = "";
    if (this.textarea) this.textarea.value = value;
    await updateField(this.app, this.file, this.fieldKey, value);
    if (this.textarea?.value === value) this.textarea.defaultValue = value;
    if (typeof contact._filePath === "string") {
      await setSuiviField(this.app, this.file, `${this.fieldKey}_linked_path`, contact._filePath);
      this.linkedPath = contact._filePath;
      this.renderUpdateButton();
    }
    this.resultsEl?.empty();
  }

  /** Écriture directe du champ (saisie libre, hors sélection de contact)
   * — si le champ est vidé, le lien vers un éventuel contact est retiré
   * (il n'a plus de sens une fois le texte effacé), même règle que
   * l'original. */
  async saveField(value: string): Promise<void> {
    await updateField(this.app, this.file, this.fieldKey, value);
    if (!value.trim() && this.linkedPath) {
      await setSuiviField(this.app, this.file, `${this.fieldKey}_linked_path`, "");
      this.linkedPath = "";
      this.renderUpdateButton();
    }
  }

  private openCreateContactModal(): void {
    new ContactModal(this.app, null, (created) => this.createContact(created)).open();
  }

  /** Action explicite "Nouveau contact" — n'importe pas le champ du
   * courrier dans le contact créé (contrairement à un "enregistrer sous",
   * ce serait surprenant) : une fiche vierge, comme l'original. */
  async createContact(contact: Contact): Promise<void> {
    await saveContactToFile(this.app, this.settings, contact);
  }

  private openUpdateLinkedContactModal(): void {
    if (!this.linkedPath) return;
    const contactFile = this.app.vault.getAbstractFileByPath(this.linkedPath);
    if (!(contactFile instanceof TFile)) return;
    const cache = this.app.metadataCache.getFileCache(contactFile);
    const current: Contact = { ...(cache?.frontmatter ?? {}), _filePath: this.linkedPath };
    new ContactModal(this.app, current, (updated) => this.updateLinkedContact(contactFile, updated)).open();
  }

  /** Action explicite "Mettre à jour le contact lié" — ouvre la fiche du
   * contact déjà lié dans `ContactModal` pour une édition confirmée par
   * l'utilisatrice, plutôt que de reconstruire ses champs en éclatant le
   * texte du courrier à l'aveugle (ce que faisait l'original, avec des
   * pertes possibles — voir AUDIT-FIDELITE.md). */
  async updateLinkedContact(contactFile: TFile, updated: Contact): Promise<void> {
    await updateContactFile(this.app, contactFile, updated);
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
