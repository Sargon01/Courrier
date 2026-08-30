import { PluginSettingTab, type App, type Plugin, type SettingDefinitionItem } from "obsidian";
import type { CourrierSettings } from "./types.js";
import { normalizeSafeVaultPath, UnsafeVaultPathError } from "./utils/vault-path.js";

/** Sous-ensemble minimal du plugin dont cet onglet a besoin, en plus de la
 * classe `Plugin` elle-même qu'exige `PluginSettingTab` (contrairement aux
 * vues, où un simple objet `{ settings, saveSettings }` suffit — voir
 * `ChronoHost`, `CourrierPanelHost`). */
export interface SettingsTabHost extends Plugin {
  settings: CourrierSettings;
  saveSettings(): Promise<void>;
}

/** Seuls les réglages à valeur chaîne disposent d'un contrôle déclaratif ;
 * `chrono` reste un état interne du compteur annuel. */
type StringSettingKey = Exclude<keyof CourrierSettings, "chrono">;

function validateVaultPath(value: string): string | void {
  if (!value) return;
  try {
    normalizeSafeVaultPath(value);
  } catch (error) {
    if (error instanceof UnsafeVaultPathError) return "Utilisez un chemin situé dans le coffre.";
    throw error;
  }
}

export class CourrierSettingTab extends PluginSettingTab {
  private plugin: SettingsTabHost;

  constructor(app: App, plugin: SettingsTabHost) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSettingDefinitions(): SettingDefinitionItem<StringSettingKey>[] {
    const folder = (
      name: string,
      key: "contactsFolder" | "modelesFolder" | "archiveFolder",
      placeholder: string,
      desc?: string,
    ) => ({ name, desc, control: { type: "folder" as const, key, placeholder, validate: validateVaultPath } });
    const text = (
      name: string,
      key: StringSettingKey,
      placeholder: string,
      desc?: string,
    ) => ({ name, desc, control: { type: "text" as const, key, placeholder } });
    const pathText = (
      name: string,
      key: "expediteurEnTeteImage" | "expediteurSignatureImage",
      placeholder: string,
      desc: string,
    ) => ({ name, desc, control: { type: "file" as const, key, placeholder, validate: validateVaultPath } });

    return [
      {
        type: "group" as const,
        heading: "Dossiers",
        items: [
          folder("Dossier des contacts", "contactsFolder", "Ressources/Contacts"),
          folder("Dossier des textes types", "modelesFolder", "Ressources/Modeles", "Modèles Markdown proposés lors de la création d’un courrier."),
          folder("Dossier des archives", "archiveFolder", "Archives"),
        ],
      },
      {
        type: "group" as const,
        heading: "Design d'exportation (docx)",
        items: [
          text("Police de caractères", "fontFamily", "Garamond"),
          text("Taille de la police", "fontSize", "22", "Valeur en demi-points : 22 correspond à 11 pt."),
        ],
      },
      {
        type: "group" as const,
        heading: "Expéditeur par défaut",
        items: [
          text("Nom", "expediteurNom", "Mairie de Ville", "Utilisé pour préremplir le champ expéditeur à la création d'un courrier et comme repli à l'export ou à l'impression."),
          text("Organisation", "expediteurOrganisation", ""),
          text("Adresse", "expediteurAdresse", "1 place de la Mairie"),
          text("Complément d'adresse", "expediteurComplement", ""),
          text("Code postal", "expediteurCodePostal", ""),
          text("Ville", "expediteurVille", ""),
          text("Pays (facultatif)", "expediteurPays", ""),
          text("Lieu de signature", "expediteurLieuSignature", "Hôtel de Ville"),
          pathText("Image d'en-tête", "expediteurEnTeteImage", "Ressources/logo.png", "Chemin d'une image dans le coffre."),
          pathText("Image de signature", "expediteurSignatureImage", "Ressources/signature.png", "Chemin d'une image dans le coffre."),
        ],
      },
    ];
  }
}
