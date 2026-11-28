import type { EditorialSubmission } from "../services/editorial-packet.js";
import { Modal, Notice, Setting, TFile, type App } from "obsidian";
import { FIELD_META, TEMPLATES } from "../constants.js";
import { getTextTemplates } from "../services/templates-folder.js";
import { createNewCourrier } from "../services/courrier-files.js";
import { getContactsFromFolder } from "../services/contacts.js";
import { isLetterLocale, LETTER_LOCALES, resolveLetterLocale } from "../services/letter-locale.js";
import { LETTER_PROFILES, formatLetterDate } from "../services/letter-profiles.js";
import { buildExpediteurBlock } from "../utils/expediteur.js";
import { buildContactBlock, contactLabel, submissionRecipientLabel } from "../utils/contact-format.js";
import type { ChronoHost } from "../services/chrono.js";
import type { Contact, LetterLocale, TemplateKey } from "../types.js";

/** Préremplissage optionnel (Lot 14B) — utilisé par `createSubmissionDraft`
 * (`api.ts`) pour ouvrir la modale déjà prête pour une soumission
 * éditoriale, sans jamais rien créer toute seule : l'utilisatrice garde la
 * main sur chaque champ (expéditeur, destinataire, corps, pièces jointes)
 * avant de cliquer "Créer" elle-même. Toutes les clés restent facultatives
 * — la modale fonctionne à l'identique sans ce paramètre. */
export interface NewCourrierPrefill {
  templateKey?: TemplateKey;
  title?: string;
  objet?: string;
  initialBody?: string;
  editorialSubmission?: EditorialSubmission;
  onCreated?: (path: string) => void;
  sender?: string;
  recipient?: string;
  recipientName?: string;
  sourceLetter?: TFile;
  submissionBodyForLocale?: (locale: LetterLocale) => string;
  submissionSubjectForLocale?: (locale: LetterLocale) => string;
  /** Dossier de destination par défaut (Lot 14C, ex. `Édition/Soumissions`
   * pour une soumission) — reste un simple point de départ, toujours
   * modifiable avant de créer le courrier. Chaîne vide ou absente : la
   * modale retombe sur son propre défaut habituel (dossier du fichier
   * actif). */
  folderPath?: string;
  /** Pièces jointes prévues (Lot 14C) — chemins vault choisis par
   * l'appelante (voir `pieceJointes`, `api.ts`), écrits dans `fm.pj` à la
   * création (voir `courrier-submission.ts`), jamais copiés ni envoyés
   * par cette modale elle-même. */
  pieceJointes?: string[];
  submissionProjectName?: string;
  /** Origine explicitement affichée lors de la préparation d'une soumission. */
  modelOrigin?: string;
  exportManuscritDocx?: (destinationFolderPath: string, suggestedBaseName: string) => Promise<string | undefined>;
  exportEditorialDocumentDocx?: (
    sourceFilePath: string,
    destinationFolderPath: string,
    suggestedBaseName: string
  ) => Promise<string | undefined>;
  locale?: LetterLocale;
}

class ExistingSubmissionModal extends Modal {
  constructor(
    app: App,
    private existingPath: string,
    private onCreateNew: () => void,
    private onOpenExisting?: (path: string) => void
  ) { super(app); }

  onOpen(): void {
    this.contentEl.createEl("h3", { text: "Soumission déjà existante" });
    this.contentEl.createEl("p", { text: "Une soumission existe déjà pour ce projet et ce destinataire." });
    new Setting(this.contentEl)
      .addButton((button) => button.setButtonText("Annuler").onClick(() => this.close()))
      .addButton((button) => button.setButtonText("Ouvrir l’existante").setCta().onClick(() => {
        const file = this.app.vault.getAbstractFileByPath(this.existingPath);
        this.close();
        if (!(file instanceof TFile)) new Notice("La soumission existante est introuvable.");
        else if (this.onOpenExisting) this.onOpenExisting(file.path);
        else void this.app.workspace.getLeaf(false).openFile(file);
      }))
      .addButton((button) => button.setButtonText("Créer une nouvelle").onClick(() => {
        this.close();
        this.onCreateNew();
      }));
  }
}

/** Modale légère de création — reconstruit `NewCourrierModal`
 * (reference/main.js lignes 189-215), enrichie des champs demandés pour ce
 * lot (destinataire, objet, date, référence, dossier, modèle) — voir
 * RECONSTRUCTION_PLAN.md, Lot 8 — puis, aux Lots 12/14, de sélecteurs de
 * contact facultatifs qui préremplissent expéditeur et destinataire (voir
 * `buildContactBlock`, `utils/contact-format.ts`), et d'un préremplissage
 * facultatif (`NewCourrierPrefill`, Lot 14B) pour l'intégration Feuillets.
 * `ChronoHost` (Lot 3) est un sur-ensemble exact de ce dont cette modale a
 * besoin (`settings` + `saveSettings`) : aucun nouveau type d'hôte
 * introduit. */
export class NewCourrierModal extends Modal {
  private host: ChronoHost;
  private templateKey: TemplateKey;
  private locale: LetterLocale;
  private title: string;
  private expediteur: string;
  private destinataire = "";
  private objet: string;
  private date: string;
  private ref = "";
  private folderPath: string;
  private templatePath = "";
  private initialBody: string | undefined;
  private submissionBodyForLocale: NewCourrierPrefill["submissionBodyForLocale"];
  private submissionSubjectForLocale: NewCourrierPrefill["submissionSubjectForLocale"];
  private editorialSubmission?: EditorialSubmission;
  private submitting = false;
  private pieceJointes: string[] | undefined;
  private submissionProjectName: string | undefined;
  private modelOrigin: string | undefined;
  private exportManuscritDocx: NewCourrierPrefill["exportManuscritDocx"];
  private exportEditorialDocumentDocx: NewCourrierPrefill["exportEditorialDocumentDocx"];
  private submissionRecipientName = "";
  private dateRelance = "";
  private modelOriginEl: HTMLElement | null = null;
  private errorEl: HTMLElement | null = null;
  private warningEl: HTMLElement | null = null;
  private expediteurControl: { setValue(v: string): unknown } | null = null;
  private destinataireControl: { setValue(v: string): unknown } | null = null;
  private localeControl: { setValue(v: string): unknown } | null = null;
  private objetControl: { setValue(v: string): unknown } | null = null;
  private objetWasManuallyEdited = false;
  private updatingObjetControl = false;
  private localeIsExplicit: boolean;
  private dateControl: { setValue(v: string): unknown } | null = null;
  private dateWasManuallyEdited = false;
  private selectedExpediteurContact: Contact | null = null;
  private generatedExpediteur = "";
  private selectedDestinataireContact: Contact | null = null;
  private generatedDestinataire = "";

  constructor(app: App, host: ChronoHost, private prefill: NewCourrierPrefill = {}) {
    super(app);
    this.host = host;
    this.templateKey = prefill.templateKey ?? "administratif";
    this.localeIsExplicit = isLetterLocale(prefill.locale);
    this.locale = resolveLetterLocale(prefill.locale);
    this.title = prefill.title ?? "";
    this.destinataire = prefill.recipient ?? "";
    this.submissionRecipientName = prefill.recipientName ?? "";
    this.objet = prefill.objet ?? "";
    this.initialBody = prefill.initialBody;
    this.editorialSubmission = prefill.editorialSubmission;
    this.submissionBodyForLocale = prefill.submissionBodyForLocale;
    this.submissionSubjectForLocale = prefill.submissionSubjectForLocale;
    this.pieceJointes = prefill.pieceJointes;
    this.submissionProjectName = prefill.submissionProjectName;
    this.modelOrigin = prefill.modelOrigin;
    this.exportManuscritDocx = prefill.exportManuscritDocx;
    this.exportEditorialDocumentDocx = prefill.exportEditorialDocumentDocx;
    // Préempli depuis l'identité d'expéditeur par défaut des réglages
    // (Lot 13, voir AUDIT-FIDELITE.md §Corrections) — librement modifiable
    // ensuite, jamais imposé.
    this.expediteur = prefill.sender || buildExpediteurBlock(host.settings);
    // Même format que la date auto-générée à la création (voir
    // `createNewCourrier`) — préremplie mais librement modifiable, FIELD_META
    // la déclare en simple champ texte, pas un sélecteur de date natif.
    this.date = formatLetterDate(new Date(), this.locale);
    // Dossier par défaut : celui du fichier actif, comme l'original
    // (`getActiveFile()?.parent?.path || ''`) — un point de départ
    // pratique, jamais imposé (le champ reste éditable).
    const activeFile = app.workspace.getActiveFile();
    this.folderPath = prefill.folderPath || activeFile?.parent?.path || "";
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("courrier-modal");
    const withoutLetter = this.editorialSubmission?.withoutLetter === true;
    const source = this.prefill.sourceLetter;
    contentEl.createEl("h3", {
      text: withoutLetter ? "Soumission sans lettre" : source ? "Préparer une soumission" : "Nouveau courrier",
      cls: "courrier-modal-title",
    });
    const contacts = getContactsFromFolder(this.app, this.host.settings);
    if (withoutLetter || source) {
      if (source) contentEl.createDiv({ cls: "courrier-modal-model-origin", text: `Copie de la lettre « ${source.basename} »` });
      this.renderRecipientFields(contentEl, contacts);
      this.renderSubmitActions(contentEl);
      return;
    }

    if (this.modelOrigin) {
      this.modelOriginEl = contentEl.createDiv({ cls: "courrier-modal-model-origin", text: this.modelOrigin });
    }

    new Setting(contentEl).setName("Type de courrier").addDropdown((dd) => {
      for (const key of Object.keys(TEMPLATES) as TemplateKey[]) dd.addOption(key, TEMPLATES[key].label);
      dd.setValue(this.templateKey);
      dd.onChange((value) => {
        this.templateKey = value as TemplateKey;
        this.updateWarning();
      });
    });

    new Setting(contentEl).setName("Pays / langue du courrier").addDropdown((dd) => {
      this.localeControl = dd;
      for (const locale of LETTER_LOCALES) dd.addOption(locale, LETTER_PROFILES[locale].label);
      dd.setValue(this.locale);
      dd.onChange((value) => {
        const locale = resolveLetterLocale(value);
        if (locale !== this.locale) {
          this.localeIsExplicit = true;
          this.applyLocale(locale);
        }
      });
    });

    new Setting(contentEl).setName("Titre ou nom du fichier").addText((text) => {
      text.setPlaceholder("Déduit de l'objet ou du destinataire si laissé vide");
      text.setValue(this.title);
      text.onChange((value) => {
        this.title = value;
      });
    });

    new Setting(contentEl).setName("Expéditeur").addTextArea((text) => {
      this.expediteurControl = text;
      text.setValue(this.expediteur);
      text.onChange((value) => {
        this.expediteur = value;
        if (this.selectedExpediteurContact && value !== this.generatedExpediteur) {
          this.selectedExpediteurContact = null;
          this.generatedExpediteur = "";
        }
      });
    });

    // Sélecteurs de contact facultatifs (Lot 12, étendu au Lot 14 à
    // l'expéditeur) : n'apparaissent que s'il existe au moins un contact
    // dans le dossier configuré (même pattern que le "Modèle de texte"
    // ci-dessous) — pas de sélecteur vide et déroutant sinon. Réutilise
    // `getContactsFromFolder` (Lot 3, aucune logique de lecture de contact
    // dupliquée). Remplit le champ mais ne crée aucun lien persistant avec
    // le contact ici : la modale crée un courrier qui n'existe pas encore,
    // le lien "contact source" (utilisé pour la mise à jour explicite,
    // voir le panneau) n'a de sens qu'une fois le fichier créé.
    if (contacts.length > 0) {
      new Setting(contentEl).setName("Contact expéditeur (facultatif)").addDropdown((dd) => {
        dd.addOption("", "— aucun —");
        for (const contact of contacts) {
          if (typeof contact._filePath === "string") dd.addOption(contact._filePath, contactLabel(contact));
        }
        dd.onChange((path) => {
          const chosen = contacts.find((c) => c._filePath === path);
          if (!chosen) return;
          this.selectedExpediteurContact = chosen;
          const value = buildContactBlock(chosen, this.locale);
          this.generatedExpediteur = value;
          this.expediteur = value;
          this.expediteurControl?.setValue(value);
        });
      });
    }

    this.renderRecipientFields(contentEl, contacts);

    new Setting(contentEl).setName("Objet").addText((text) => {
      this.objetControl = text;
      text.setValue(this.objet);
      text.onChange((value) => {
        this.objet = value;
        if (!this.updatingObjetControl) this.objetWasManuallyEdited = true;
        this.updateWarning();
      });
    });

    new Setting(contentEl).setName("Date").addText((text) => {
      this.dateControl = text;
      text.setValue(this.date);
      text.onChange((value) => {
        const previous = this.date;
        this.date = value;
        if (value !== previous) this.dateWasManuallyEdited = true;
      });
    });

    new Setting(contentEl).setName("Référence (facultatif)").addText((text) => {
      text.setPlaceholder("Générée automatiquement si laissée vide");
      text.onChange((value) => {
        this.ref = value;
      });
    });

    new Setting(contentEl).setName("Dossier de destination").addText((text) => {
      text.inputEl.readOnly = !!this.editorialSubmission;
      text.setValue(this.folderPath);
      text.onChange((value) => {
        this.folderPath = value;
      });
    });

    // Modèle facultatif : n'apparaît que s'il existe au moins un modèle de
    // texte dans le dossier configuré (Lot 3, `getTextTemplates`) — pas de
    // sélecteur vide et déroutant sinon.
    const templates = getTextTemplates(this.app, this.host.settings);
    if (templates.length > 0) {
      new Setting(contentEl).setName("Modèle de texte (facultatif)").addDropdown((dd) => {
        dd.addOption("", "— aucun —");
        for (const entry of templates) dd.addOption(entry.path, entry.displayName);
        dd.onChange((value) => {
          this.templatePath = value;
          const selected = templates.find((entry) => entry.path === value);
          this.modelOrigin = selected ? `Modèle Courrier : ${selected.displayName}` : "Aucun modèle — lettre vide";
          if (!selected) this.initialBody = undefined;
          this.modelOriginEl?.setText(this.modelOrigin);
        });
      });
    }

    // Avertissement non bloquant (Lot 13, voir AUDIT-FIDELITE.md
    // §Corrections : "ne pas créer un courrier incomplet sans avertissement
    // clair") — recalculé à chaque changement de type ou d'objet, jamais
    // fait planter la création : `validateBeforeExport` (Lot 3) reste le
    // seul point qui bloque réellement, à l'export.
    this.warningEl = contentEl.createDiv({ cls: "courrier-modal-warning" });
    this.updateWarning();

    this.renderSubmitActions(contentEl);
  }

  private renderRecipientFields(contentEl: HTMLElement, contacts: Contact[]): void {
    new Setting(contentEl).setName("Destinataire").addTextArea((text) => {
      this.destinataireControl = text;
      text.setValue(this.destinataire);
      text.onChange((value) => {
        this.destinataire = value;
        if (this.selectedDestinataireContact && value === this.generatedDestinataire) return;
        this.selectedDestinataireContact = null;
        this.generatedDestinataire = "";
        this.submissionRecipientName = "";
      });
    });

    if (contacts.length > 0) {
      new Setting(contentEl).setName("Contact destinataire (facultatif)").addDropdown((dd) => {
        dd.addOption("", "— aucun —");
        for (const contact of contacts) {
          if (typeof contact._filePath === "string") dd.addOption(contact._filePath, contactLabel(contact));
        }
        dd.onChange((path) => {
          const chosen = contacts.find((c) => c._filePath === path);
          if (!chosen) return;
          this.applyRecipientLocalePreference(chosen);
          // Remplit le destinataire, mais ne crée aucun lien avec le
          // contact : la valeur est copiée une fois, librement modifiable
          // ensuite, et le courrier reste autonome si le contact disparaît
          // plus tard (contrainte explicite du Lot 12).
          this.selectedDestinataireContact = chosen;
          const value = buildContactBlock(chosen, this.locale);
          this.generatedDestinataire = value;
          this.destinataire = value;
          this.submissionRecipientName = submissionRecipientLabel(chosen);
          this.destinataireControl?.setValue(value);
        });
      });
    }
  }

  private renderSubmitActions(contentEl: HTMLElement): void {
    if (this.submissionProjectName) {
      new Setting(contentEl).setName("Date de relance (facultative)").addText((text) => {
        text.inputEl.type = "date";
        text.onChange((value) => { this.dateRelance = value; });
      });
    }

    this.errorEl = contentEl.createDiv({ cls: "courrier-modal-error" });

    new Setting(contentEl)
      .addButton((btn) => btn.setButtonText("Annuler").onClick(() => this.close()))
      .addButton((btn) => btn.setButtonText("Créer").setCta().onClick(() => this.submit()));
  }

  /** Champs requis (`FIELD_META[key].required`) du gabarit sélectionné qui
   * ne seront pas renseignés par cette modale — soit parce que le champ
   * est resté vide (`objet`), soit parce que cette modale ne le collecte
   * pas du tout (ex. `a`, propre au gabarit note, non repris ici — hors
   * périmètre de ce lot, voir RECONSTRUCTION_PLAN.md). */
  private computeMissingRequiredFields(): string[] {
    const collected: Partial<Record<string, string>> = { objet: this.objet };
    const missing: string[] = [];
    for (const key of TEMPLATES[this.templateKey].fields) {
      const meta = FIELD_META[key];
      if (!meta?.required) continue;
      if (!(collected[key] ?? "").trim()) missing.push(meta.label);
    }
    return missing;
  }

  private updateWarning(): void {
    if (!this.warningEl) return;
    const missing = this.computeMissingRequiredFields();
    this.warningEl.setText(missing.length > 0 ? `Ce courrier sera créé incomplet — champ(s) requis manquant(s) : ${missing.join(", ")}.` : "");
  }

  private applyLocale(locale: LetterLocale): void {
    if (this.locale === locale) return;
    this.locale = locale;
    this.localeControl?.setValue(locale);
    if (!this.dateWasManuallyEdited) {
      const newDate = formatLetterDate(new Date(), this.locale);
      this.date = newDate;
      this.dateControl?.setValue(newDate);
    }
    if (this.submissionBodyForLocale) this.initialBody = this.submissionBodyForLocale(this.locale);
    if (this.submissionSubjectForLocale && !this.objetWasManuallyEdited) {
      this.objet = this.submissionSubjectForLocale(this.locale);
      this.setObjetControlValue(this.objet);
      this.updateWarning();
    }
    this.refreshSelectedExpediteurForLocale();
    this.refreshSelectedDestinataireForLocale();
  }

  private setObjetControlValue(value: string): void {
    this.updatingObjetControl = true;
    try {
      this.objetControl?.setValue(value);
    } finally {
      this.updatingObjetControl = false;
    }
  }

  private applyRecipientLocalePreference(contact: Contact): void {
    if (this.localeIsExplicit || !isLetterLocale(contact.locale_courrier)) return;
    this.applyLocale(contact.locale_courrier);
  }

  private refreshSelectedExpediteurForLocale(): void {
    if (!this.selectedExpediteurContact || this.expediteur !== this.generatedExpediteur) return;
    const value = buildContactBlock(this.selectedExpediteurContact, this.locale);
    this.generatedExpediteur = value;
    this.expediteur = value;
    this.expediteurControl?.setValue(value);
  }

  private refreshSelectedDestinataireForLocale(): void {
    if (!this.selectedDestinataireContact || this.destinataire !== this.generatedDestinataire) return;
    const value = buildContactBlock(this.selectedDestinataireContact, this.locale);
    this.generatedDestinataire = value;
    this.destinataire = value;
    this.destinataireControl?.setValue(value);
  }

  private async submit(forceNewSubmission = false): Promise<void> {
    if (this.submitting) return;
    this.submitting = true;
    this.errorEl?.setText("");

    const result = await createNewCourrier(this.app, this.host, {
      sourceLetter: this.prefill.sourceLetter,
      templateKey: this.templateKey,
      locale: this.locale,
      title: this.title,
      expediteur: this.editorialSubmission?.withoutLetter ? "" : this.expediteur,
      destinataire: this.destinataire,
      objet: this.objet,
      date: this.date,
      ref: this.ref,
      folderPath: this.folderPath,
      templatePath: this.templatePath,
      initialBody: this.initialBody,
      editorialSubmission: this.editorialSubmission,
      pieceJointes: this.pieceJointes,
      submissionProjectName: this.submissionProjectName,
      submissionRecipientName: this.submissionRecipientName,
      forceNewSubmission,
      modelOrigin: this.modelOrigin,
      dateRelance: this.dateRelance,
      exportManuscritDocx: this.exportManuscritDocx,
      exportEditorialDocumentDocx: this.exportEditorialDocumentDocx,
    }).finally(() => { this.submitting = false; });

    if (!result.success) {
      if (result.existingPath) {
        new ExistingSubmissionModal(this.app, result.existingPath, () => { void this.submit(true); }, path => {
          this.close();
          if (this.prefill.onCreated) this.prefill.onCreated(path);
          else {
            const existing = this.app.vault.getAbstractFileByPath(path);
            if (existing instanceof TFile) void this.app.workspace.getLeaf(false).openFile(existing);
          }
        }).open();
        return;
      }
      new Notice(result.message);
      this.errorEl?.setText(result.message);
      // Volontairement PAS de this.close() ici : une erreur d'écriture
      // laisse la modale ouverte, avec les valeurs déjà saisies, plutôt
      // que de forcer à tout retaper (voir RECONSTRUCTION_PLAN.md, Lot 8).
      return;
    }

    // Ouvrir le fichier créé déclenche l'événement standard "file-open" —
    // le panneau Courrier (Lot 7) y est déjà abonné (`registerEvent`) et se
    // rafraîchit tout seul : aucun couplage direct modale → vue nécessaire.
    if (!this.editorialSubmission?.withoutLetter || !this.prefill.onCreated) await this.app.workspace.getLeaf(false).openFile(result.file);
    new Notice(this.editorialSubmission?.withoutLetter ? "Soumission créée." : `Nouveau courrier créé${result.ref ? ` — Réf. ${result.ref}` : ""}`);
    this.close();
    this.prefill.onCreated?.(result.file.path);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
