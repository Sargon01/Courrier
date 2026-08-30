import { Modal, Setting, type App, type TFile } from "obsidian";
import { updateField } from "../utils/frontmatter.js";
import { LETTER_LOCALES, isLetterLocale, resolveLetterLocale } from "../services/letter-locale.js";
import { LETTER_PROFILES } from "../services/letter-profiles.js";
import type { CourrierFrontmatter, LetterLocale } from "../types.js";

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Modale « Modifier les informations » (Lot 14) — vue d'ensemble des
 * champs déjà éditables individuellement dans le panneau (expéditeur,
 * destinataire, lieu d'envoi, signature), rassemblés pour une édition en
 * une seule fois plutôt que de faire défiler le panneau section par
 * section. N'introduit aucune nouvelle clé YAML ni logique d'écriture :
 * chaque champ passe par `updateField` (Lot 2), déjà utilisé partout
 * ailleurs. */
export class EditCourrierInfoModal extends Modal {
  private file: TFile;
  private expediteur: string;
  private destinataire: string;
  private lieu: string;
  private signature: string;
  private locale: LetterLocale;
  private localeTouched = false;

  constructor(app: App, file: TFile, fm: CourrierFrontmatter) {
    super(app);
    this.file = file;
    this.expediteur = asString(fm.expediteur);
    this.destinataire = asString(fm.destinataire);
    this.lieu = asString(fm.lieu);
    this.signature = asString(fm.signature);
    this.locale = resolveLetterLocale(fm.locale);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("courrier-modal");
    contentEl.createEl("h3", { text: "Modifier les informations", cls: "courrier-modal-title" });

    new Setting(contentEl).setName("Expéditeur").addTextArea((text) => {
      text.setValue(this.expediteur);
      text.onChange((value) => {
        this.expediteur = value;
      });
    });

    new Setting(contentEl).setName("Destinataire").addTextArea((text) => {
      text.setValue(this.destinataire);
      text.onChange((value) => {
        this.destinataire = value;
      });
    });

    new Setting(contentEl).setName("Lieu d'envoi").addText((text) => {
      text.setValue(this.lieu);
      text.onChange((value) => {
        this.lieu = value;
      });
    });

    new Setting(contentEl).setName("Signature").addTextArea((text) => {
      text.setValue(this.signature);
      text.onChange((value) => {
        this.signature = value;
      });
    });

    new Setting(contentEl).setName("Pays / langue du courrier").addDropdown((dropdown) => {
      for (const locale of LETTER_LOCALES) dropdown.addOption(locale, LETTER_PROFILES[locale].label);
      dropdown.setValue(this.locale).onChange((value) => {
        if (isLetterLocale(value)) {
          this.locale = value;
          this.localeTouched = true;
        }
      });
    });

    new Setting(contentEl)
      .addButton((btn) => btn.setButtonText("Annuler").onClick(() => this.close()))
      .addButton((btn) => btn.setButtonText("Enregistrer").setCta().onClick(() => this.submit()));
  }

  private async submit(): Promise<void> {
    await this.save();
    this.close();
  }

  /** Écrit les 4 champs — appelable directement depuis les tests, même
   * convention que le reste du plugin (le clic réel encapsule une promesse
   * qui ne peut plus être attendue une fois branchée sur un événement DOM). */
  async save(): Promise<void> {
    await updateField(this.app, this.file, "expediteur", this.expediteur);
    await updateField(this.app, this.file, "destinataire", this.destinataire);
    await updateField(this.app, this.file, "lieu", this.lieu);
    await updateField(this.app, this.file, "signature", this.signature);
    if (this.localeTouched) await updateField(this.app, this.file, "locale", this.locale);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
