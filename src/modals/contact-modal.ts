import { Modal, Setting, type App } from "obsidian";
import { CONTACT_FIELDS } from "../constants.js";
import { LETTER_LOCALES, isLetterLocale } from "../services/letter-locale.js";
import { LETTER_PROFILES } from "../services/letter-profiles.js";
import type { Contact, LetterLocale } from "../types.js";

/** Modale de création/édition d'un contact (Lot 12) — port simplifié de
 * `ContactModal` (reference/main.js lignes 133-135, voir INVENTORY.md
 * §133) : un champ texte par entrée de `CONTACT_FIELDS` (source unique de
 * vérité pour la liste des champs, partagée avec l'indicateur "contact
 * incomplet" de `courrier-contacts-view.ts`). Ne touche jamais elle-même
 * au coffre — l'appelante décide via `onSave` s'il s'agit d'une création
 * (`saveContactToFile`) ou d'une modification (`updateContactFile`), même
 * séparation des responsabilités que l'original. */
export class ContactModal extends Modal {
  private contact: Contact;
  private onSave: (contact: Contact) => void | Promise<void>;
  private localePreference: LetterLocale | "";
  private localePreferenceTouched = false;

  constructor(app: App, contact: Contact | null, onSave: (contact: Contact) => void | Promise<void>) {
    super(app);
    this.contact = { ...(contact ?? {}) };
    this.onSave = onSave;
    this.localePreference = isLetterLocale(this.contact.locale_courrier) ? this.contact.locale_courrier : "";
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("courrier-modal");
    contentEl.createEl("h3", { text: this.contact._filePath ? "Modifier le contact" : "Nouveau contact", cls: "courrier-modal-title" });

    for (const field of CONTACT_FIELDS) {
      new Setting(contentEl).setName(field.label).addText((text) => {
        const current = this.contact[field.key];
        text.setValue(typeof current === "string" ? current : "");
        text.onChange((value) => {
          this.contact[field.key] = value;
        });
      });
    }

    new Setting(contentEl).setName("Langue de correspondance préférée").addDropdown((dropdown) => {
      dropdown.addOption("", "— aucune préférence —");
      for (const locale of LETTER_LOCALES) dropdown.addOption(locale, LETTER_PROFILES[locale].label);
      dropdown.setValue(this.localePreference);
      dropdown.onChange((value) => {
        if (value === "") {
          this.localePreference = "";
          this.localePreferenceTouched = true;
        } else if (isLetterLocale(value)) {
          this.localePreference = value;
          this.localePreferenceTouched = true;
        }
      });
    });

    new Setting(contentEl)
      .addButton((btn) => btn.setButtonText("Annuler").onClick(() => this.close()))
      .addButton((btn) => btn.setButtonText("Enregistrer").setCta().onClick(() => this.submit()));
  }

  private async submit(): Promise<void> {
    const trimmed: Contact = { ...this.contact };
    for (const field of CONTACT_FIELDS) {
      const value = trimmed[field.key];
      if (typeof value === "string") trimmed[field.key] = value.trim();
    }
    if (this.localePreferenceTouched) {
      if (this.localePreference) trimmed.locale_courrier = this.localePreference;
      else delete trimmed.locale_courrier;
    }
    await this.onSave(trimmed);
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
