import { PluginSettingTab, Setting, type App, type Plugin } from "obsidian";
import type { CourrierSettings } from "./types.js";

/** Sous-ensemble minimal du plugin dont cet onglet a besoin, en plus de la
 * classe `Plugin` elle-même qu'exige `PluginSettingTab` (contrairement aux
 * vues, où un simple objet `{ settings, saveSettings }` suffit — voir
 * `ChronoHost`, `CourrierPanelHost`). */
export interface SettingsTabHost extends Plugin {
  settings: CourrierSettings;
  saveSettings(): Promise<void>;
}

/** Seuls les réglages à valeur chaîne sont éditables via `textSetting` —
 * `chrono` (compteur numérique par année) n'a jamais eu de contrôle dans
 * l'onglet de réglages, fidèle à l'original (voir INVENTORY.md §12/§13). */
type StringSettingKey = Exclude<keyof CourrierSettings, "chrono">;

/** Onglet de réglages (Lot 13) — restaure `CourrierSettingTab`
 * (reference/main.js lignes 937-996, absente de la reconstruction avant ce
 * lot, voir AUDIT-FIDELITE.md §7) : les 3 dossiers + police/taille sont un
 * port fidèle. La section « Expéditeur par défaut » est nouvelle par
 * rapport à l'original (qui n'avait aucune identité d'expéditeur globale)
 * — ajoutée pour résoudre le blocage réel constaté : sans elle, aucune UI
 * du plugin ne permet de saisir un expéditeur nulle part. */
export class CourrierSettingTab extends PluginSettingTab {
  private plugin: SettingsTabHost;

  constructor(app: App, plugin: SettingsTabHost) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    this.textSetting(containerEl, "Dossier des contacts", "contactsFolder", "Ressources/Contacts");
    this.textSetting(containerEl, "Dossier des textes types (modèles)", "modelesFolder", "Ressources/Modeles");
    this.textSetting(containerEl, "Dossier des archives", "archiveFolder", "Archives");

    new Setting(containerEl).setName("Design d'exportation (DOCX)").setHeading();
    this.textSetting(containerEl, "Police de caractères", "fontFamily", "Garamond");
    this.textSetting(containerEl, "Taille de la police", "fontSize", "22");

    new Setting(containerEl)
      .setName("Expéditeur par défaut")
      .setDesc("Utilisé pour préremplir le champ expéditeur à la création d'un courrier, et comme repli à l'export/l'impression si un courrier ne précise pas le sien. Toujours modifiable courrier par courrier.")
      .setHeading();
    this.textSetting(containerEl, "Nom", "expediteurNom", "Mairie de Ville");
    this.textSetting(containerEl, "Organisation", "expediteurOrganisation", "");
    this.textSetting(containerEl, "Adresse", "expediteurAdresse", "1 place de la Mairie");
    this.textSetting(containerEl, "Complément d'adresse", "expediteurComplement", "");
    this.textSetting(containerEl, "Code postal", "expediteurCodePostal", "");
    this.textSetting(containerEl, "Ville", "expediteurVille", "");
    this.textSetting(containerEl, "Pays (facultatif)", "expediteurPays", "");
    this.textSetting(containerEl, "Lieu de signature", "expediteurLieuSignature", "Hôtel de Ville");
    this.textSetting(containerEl, "Image d'en-tête (chemin, facultatif)", "expediteurEnTeteImage", "Ressources/logo.png");
    this.textSetting(containerEl, "Image de signature (chemin, facultatif)", "expediteurSignatureImage", "Ressources/signature.png");
  }

  private textSetting(containerEl: HTMLElement, name: string, key: StringSettingKey, placeholder: string): void {
    new Setting(containerEl).setName(name).addText((text) => {
      text.setPlaceholder(placeholder);
      text.setValue(this.plugin.settings[key]);
      text.onChange(async (value) => {
        this.plugin.settings[key] = value;
        await this.plugin.saveSettings();
      });
    });
  }
}
