import { Modal, Setting, type App } from "obsidian";

/** Confirmation explicite avant une action destructrice (Lot 12,
 * suppression d'un contact) — générique, pas spécifique aux contacts,
 * réutilisable ailleurs si besoin. Rien ne se passe si l'utilisatrice
 * ferme la modale sans cliquer "Confirmer" (croix, touche Échap, clic hors
 * modale) : `onConfirm` n'est appelé que par ce bouton. */
export class ConfirmModal extends Modal {
  private message: string;
  private confirmLabel: string;
  private onConfirm: () => void | Promise<void>;

  constructor(app: App, message: string, confirmLabel: string, onConfirm: () => void | Promise<void>) {
    super(app);
    this.message = message;
    this.confirmLabel = confirmLabel;
    this.onConfirm = onConfirm;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("courrier-modal");
    contentEl.createEl("p", { text: this.message });

    new Setting(contentEl)
      .addButton((btn) => btn.setButtonText("Annuler").onClick(() => this.close()))
      .addButton((btn) =>
        btn
          .setButtonText(this.confirmLabel)
          .setDestructive()
          .onClick(() => {
            const result = this.onConfirm();
            if (result instanceof Promise) result.catch((err: unknown) => console.error(err));
            this.close();
          })
      );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
