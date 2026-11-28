import { getPacketLetter, remapSubmissionSources } from "./services/editorial-packet.js";
import { Notice, Plugin } from "obsidian";
import { DEFAULT_SETTINGS, type CourrierSettings } from "./types.js";
import { exportCourrierDocx } from "./export/docx-export.js";
import { checkPrintAvailability, printCourrier } from "./export/print-view.js";
import { activateCourrierPanel, CourrierPanelView, VIEW_TYPE_COURRIER_PANEL } from "./views/courrier-panel-view.js";
import { activateCourrierRegistre, CourrierRegistreView, VIEW_TYPE_COURRIER_REGISTRE } from "./views/courrier-registre-view.js";
import { activateCourrierKanban, CourrierKanbanView, VIEW_TYPE_COURRIER_KANBAN } from "./views/courrier-kanban-view.js";
import { activateCourrierContacts, CourrierContactsView, VIEW_TYPE_COURRIER_CONTACTS } from "./views/courrier-contacts-view.js";
import { CourrierSettingTab } from "./settings-tab.js";
import { NewCourrierModal } from "./modals/new-courrier-modal.js";
import { createSubmissionDraft, exportSubmissionDocx, duplicateSubmission, prepareSubmissionFromLetter, listProjectSubmissions, openSubmissionPacket, markApiSubmissionAsSent, type CourrierPublicApi, type CreateSubmissionDraftResult, type SubmissionDraftData } from "./api.js";

/** Squelette minimal (Lots 0-4) complété commande par commande (export
 * DOCX au Lot 5, impression/PDF au Lot 6) puis d'une vue au Lot 7 — ajouts
 * chirurgicaux, explicitement demandés lot par lot, plutôt que
 * l'assemblage complet du plugin (registre, contacts, ruban complet,
 * onglet de réglages) qui reste réparti sur les lots suivants (voir
 * RECONSTRUCTION_PLAN.md). Aucune modale n'est reconstruite ici. */
export default class CourrierPlugin extends Plugin {
  settings!: CourrierSettings;

  /** Surface publique lue par des greffons compagnons (Lot 14B — voir
   * `api.ts`) — nommée `api` par convention Obsidian
   * (`app.plugins.plugins["courrier"].api`), même convention déjà en place
   * côté Feuillets (`app.plugins.plugins["feuillets"].api`). Aucun couplage
   * inverse : Courrier n'importe et ne référence jamais Feuillets. */
  api: CourrierPublicApi = {
    getPacketLetter: filePath => getPacketLetter(this.app, this.settings, filePath),
    prepareSubmissionFromLetter: data => prepareSubmissionFromLetter(this, data),
    createSubmissionDraft: (data: SubmissionDraftData): CreateSubmissionDraftResult => createSubmissionDraft(this, data),
    openSubmissionPacket: (filePath) => openSubmissionPacket(this, filePath),
    duplicateSubmission: (filePath) => duplicateSubmission(this, filePath),
    listProjectSubmissions: (editionFolderPath: string) => listProjectSubmissions(this, editionFolderPath),
    exportSubmissionDocx: (filePath: string) => exportSubmissionDocx(this, filePath),
    markSubmissionAsSent: (filePath: string, dates) => markApiSubmissionAsSent(this, filePath, dates),
  };

  async onload(): Promise<void> {
    await this.loadSettings();
    let submissionRenames = Promise.resolve();
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
      const newPath = file.path;
      submissionRenames = submissionRenames.then(() => remapSubmissionSources(this.app, oldPath, newPath))
        .catch((error: unknown) => console.error("Impossible d’actualiser les sources des soumissions", error));
    }));
    this.addSettingTab(new CourrierSettingTab(this.app, this));

    this.registerView(VIEW_TYPE_COURRIER_PANEL, (leaf) => new CourrierPanelView(leaf, this));
    this.registerView(VIEW_TYPE_COURRIER_REGISTRE, (leaf) => new CourrierRegistreView(leaf, this));
    this.registerView(VIEW_TYPE_COURRIER_KANBAN, (leaf) => new CourrierKanbanView(leaf, this));
    this.registerView(VIEW_TYPE_COURRIER_CONTACTS, (leaf) => new CourrierContactsView(leaf, this));
    this.addRibbonIcon("mail", "Courrier", () => {
      void activateCourrierRegistre(this.app);
    });

    // Identifiants sans le nom du plugin (Obsidian garantit déjà l'absence
    // de collision entre plugins — voir la remarque `no-plugin-id-in-
    // command-id` de la revue communautaire) ; noms en casse de phrase,
    // sans "Courrier" (déjà préfixé dans la palette de commandes — voir
    // INVENTORY.md §13.1, leçon tirée de l'audit de conformité).
    this.addCommand({
      id: "open-panel",
      name: "Ouvrir le panneau",
      callback: () => {
        void activateCourrierPanel(this.app);
      },
    });

    this.addCommand({
      id: "export-docx",
      name: "Exporter en .docx",
      callback: () => {
        void this.exportActiveFileAsDocx();
      },
    });

    this.addCommand({
      id: "print-pdf",
      name: "Imprimer / enregistrer en .pdf",
      callback: () => {
        void this.printActiveFile();
      },
    });

    this.addCommand({
      id: "new-letter",
      name: "Créer un document",
      callback: () => {
        new NewCourrierModal(this.app, this).open();
      },
    });

    this.addCommand({
      id: "open-registre",
      name: "Ouvrir le registre",
      callback: () => {
        void activateCourrierRegistre(this.app);
      },
    });

    this.addCommand({
      id: "open-kanban",
      name: "Ouvrir le kanban",
      callback: () => {
        void activateCourrierKanban(this.app);
      },
    });

    this.addCommand({
      id: "open-contacts",
      name: "Ouvrir les contacts",
      callback: () => {
        void activateCourrierContacts(this.app);
      },
    });
  }

  /** Résout le fichier actif et ses conditions d'éligibilité (aucune vue
   * n'est nécessaire pour ça — juste `workspace.getActiveFile()`, API
   * publique). L'orchestration proprement dite (validation, génération,
   * écriture) vit entièrement dans `exportCourrierDocx` (Lot 5), testable
   * sans passer par cette commande. */
  private async exportActiveFileAsDocx(): Promise<void> {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice("Aucun courrier actif : ouvrez d'abord un fichier Markdown à exporter.");
      return;
    }
    if (file.extension !== "md") {
      new Notice("Le fichier actif n'est pas un courrier Markdown exportable.");
      return;
    }
    await exportCourrierDocx(this.app, this.settings, file);
  }

  /** Disponibilité de l'impression vérifiée EN PREMIER, avant même de
   * regarder s'il y a un fichier actif : sur mobile, le message le plus
   * utile est "l'impression n'est pas disponible ici", pas "aucun fichier
   * actif" — peu importe qu'un courrier soit ouvert ou non, l'issue est la
   * même. `printCourrier` revérifie cette même disponibilité en interne
   * (elle doit rester correcte même appelée directement, hors commande) ;
   * la dupliquer ici évite un aller-retour de préparation de fichier pour
   * rien quand on sait déjà que l'impression échouera. */
  private async printActiveFile(): Promise<void> {
    const availability = checkPrintAvailability();
    if (!availability.available) {
      new Notice(availability.reason ?? "Impression indisponible.");
      return;
    }
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice("Aucun courrier actif : ouvrez d'abord un fichier Markdown à imprimer.");
      return;
    }
    if (file.extension !== "md") {
      new Notice("Le fichier actif n'est pas un courrier Markdown imprimable.");
      return;
    }
    await printCourrier(this.app, this.settings, file);
  }

  async loadSettings(): Promise<void> {
    const stored = (await this.loadData()) as Partial<CourrierSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, stored);
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
