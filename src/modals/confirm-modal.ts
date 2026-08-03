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
          // `setDestructive()` (remplaçant recommandé) exige Obsidian
          // 1.13.0 ; `minAppVersion` reste à 1.7.2 pour ce lot plutôt que de
          // le relever seulement pour un style de bouton — avertissement de
          // dépréciation non bloquant accepté, même statut que l'unique
          // avertissement déjà toléré depuis le Lot 6 (`prefer-create-el`).
          .setWarning()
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
