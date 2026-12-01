# Courrier

[Read this documentation in French](README-fr.md)

Courrier is a workspace for writing, managing, tracking, and exporting correspondence from Markdown notes in Obsidian. Draft letters from templates, keep an address book, track outgoing mail and follow-up dates in a register or on a Kanban board, and export letters to DOCX or PDF.

Courrier works independently of Feuillets. The optional Feuillets integration lets you assemble editorial submission packets, track them by recipient or portal, and archive what you sent.

## Install Courrier

Courrier requires Obsidian **1.13.0 or later**. Install it manually from GitHub.

1. Download `main.js`, `manifest.json`, and `styles.css` from the same published release. [Courrier releases](https://github.com/Sargon01/Courrier/releases)
2. Create the folder `<your vault>/.obsidian/plugins/courrier/` and place the three files in it. If you use a custom Obsidian configuration folder, use it in place of `.obsidian`.
3. Reload Obsidian and enable **Courrier** under **Settings → Community plugins**. Turn off Restricted mode if needed to enable community plugins.

## Get started

Courrier’s interface uses French labels, including when a letter uses an English-language profile.

1. In Obsidian’s Courrier settings, set up your default sender and, if needed, choose folders for contacts and reusable Markdown text templates.
2. Open the command palette and select **Courrier: Créer un document** (Create a document). Choose a document type and the country and language for the letter, fill in its details, and write the body in the Markdown note. You can start with a blank body or select a reusable text template.
3. With the note open, run **Courrier: Ouvrir le panneau** (Open the panel) to edit the letter’s details, link attachments from the vault, and manage its status and follow-up date.
4. Use **Courrier: Ouvrir les contacts** (Open contacts) to manage your address book and reuse sender or recipient details. Open the searchable register with **Courrier: Ouvrir le registre** (Open the register) or the envelope icon in the ribbon. Use **Courrier: Ouvrir le kanban** (Open Kanban) to see letters grouped by status. The register and board show overdue follow-ups.

## Letter templates, layouts, and typography

Courrier includes four document types: official administrative letters, business letters, personal letters (including registered mail with acknowledgment of receipt), and internal memos. Add your own Markdown text templates in the configured templates folder to reuse letter bodies.

The country and language selection sets the presentation profile, date format, document labels, and suggested salutations and closings.

| Letter profile | Layout |
| --- | --- |
| French for France (`fr-FR`) | French letter layout on A4 |
| British English (`en-GB`) | British block layout on A4 |
| US English (`en-US`) | US full-block layout on US Letter |
| German for Germany (`de-DE`) | A4 layout based on DIN 5008 Form B |
| Spanish for Spain (`es-ES`) | Classic Spanish correspondence layout on A4 |
| Turkish for Türkiye (`tr-TR`) | Official Turkish layout for administrative letters, and Turkish block layout for other letters, both on A4 |

Internal memos use a dedicated A4 layout with labels from the selected language profile. For French letters, DOCX and print output apply French typographic conventions such as curly apostrophes, guillemets, and nonbreaking spaces before selected punctuation.

## Export and platform support

- **Desktop and mobile.** Write and manage letters, use contacts, track correspondence, and export letters to DOCX. Open a letter and run **Courrier: Exporter en .docx** (Export to DOCX) to save the file in the vault.
- **Desktop.** Run **Courrier: Imprimer / enregistrer en .pdf** (Print or save as PDF). Choose a printer or save to PDF with the file name and destination you select in the system print dialog. Check that the PDF exists after saving. Opening or closing the dialog does not confirm that a file was saved.
- **Mobile.** Courrier displays a notice if you try to print or save a PDF, as the system print workflow is unavailable on mobile.

DOCX and print output interpret the letter body using the same Markdown rules.

## Editorial submissions with Feuillets

With Courrier 0.2.0 and Feuillets 4.0.0 enabled, open the project’s **Editorial folder** in Feuillets. Select **Compose packet**, then **Prepare a submission**. [Feuillets 4.0.0 release](https://github.com/Sargon01/Feuillets/releases/tag/4.0.0) · [All Feuillets releases](https://github.com/Sargon01/Feuillets/releases)

- **Generic letter.** Enable the project’s letter template to fill in the body of a new letter.
- **Existing Courrier letter.** Select the source letter to fill in the recipient and preserve its layout. Courrier creates an independent copy. If you select a letter that is already tracked as a submission, Courrier opens its existing record.
- **Without a letter.** Disable the letter template, leave Courrier letters unselected, and choose the documents. The form creates a tracking record for the recipient or portal.

Cancel the form to return to the packet you were composing. In **Preview and export**, use the displayed name and location to save the PDF in the outgoing folder (`Dossier à envoyer`), or select **Import PDF** to bring in a file saved elsewhere.

Send the packet yourself, then select **Mark as sent**. Courrier checks the required files and verifies their archived copies in `Versions envoyées` (sent versions) before recording the sent date. Set a follow-up date if needed. Use **Duplicate submission** to reuse the configuration for another recipient.

A `.feuil` package carries the letters, outgoing folders, and sent versions stored within the project tree. Drafts resolve their references from the new location. Archives retain their historical references. Transfer the address book, Courrier settings, and resources outside the project separately, then enable both plugins to continue tracking.

Earlier compatible versions of Feuillets can still open the submission form with selected attachments and supply their DOCX exports, depending on the API they expose.

## Data and privacy

Courrier stores letters, contacts, and tracking information locally in the vault as Markdown notes with YAML properties. Obsidian stores Courrier’s settings locally in the vault’s configuration folder. Courrier requires no account, collects no telemetry, and makes no network requests. The plugin’s direct file access stays within the vault.

## Development

Use **Node 24 LTS**. The `.nvmrc` file pins the version for local development and GitHub Actions.

```sh
nvm use
npm ci
npm run lint
npm run lint:obsidian
npm test
npm run build
```

The build generates `main.js` locally from source. Obsidian loads that bundle alongside `manifest.json` and `styles.css`. Node is used for validation and builds.

[Validation and release guide (in French)](PUBLICATION.md)

## License

[GNU General Public License v3.0 only (GPL-3.0-only)](LICENSE)
