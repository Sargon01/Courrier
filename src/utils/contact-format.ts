import type { Contact } from "../types.js";
import { resolveLetterLocale } from "../services/letter-locale.js";

function get(contact: Contact, key: string): string {
  return typeof contact[key] === "string" ? contact[key].trim() : "";
}

/** Construit un bloc multi-lignes (nom, organisation, fonction, adresse,
 * complément, code postal + ville, pays) à partir d'un contact — même
 * contenu que `buildContactSearchBlock` de l'original (reference/main.js,
 * voir INVENTORY.md §223 : nom/organisme/service puis adresse), adapté aux
 * champs de `CONTACT_FIELDS` (Lot 12). Lignes vides filtrées. Utilisé pour
 * préremplir aussi bien l'expéditeur que le destinataire (Lot 14) — un
 * seul point de vérité, plus de duplication entre la modale de création et
 * le panneau. */
export function formatContactAddressLines(contact: Contact, localeValue?: unknown): string[] {
  const adresse = get(contact, "adresse");
  const complement = get(contact, "complement_adresse");
  const codePostal = get(contact, "code_postal");
  const ville = get(contact, "ville");
  const region = get(contact, "region");
  const pays = get(contact, "pays");
  const locale = resolveLetterLocale(localeValue);

  if (locale === "en-GB") return [adresse, complement, ville, region, codePostal, pays].filter(Boolean);
  if (locale === "en-US") {
    const locality = codePostal && region
      ? [ville, region].filter(Boolean).join(" ") + `  ${codePostal}`
      : [ville, region, codePostal].filter(Boolean).join(" ");
    return [adresse, complement, locality, pays].filter(Boolean);
  }
  if (locale === "tr-TR") {
    const locality = ville && region
      ? [codePostal, ville].filter(Boolean).join(" ") + ` / ${region}`
      : [codePostal, ville, region].filter(Boolean).join(" ");
    return [adresse, complement, locality, pays].filter(Boolean);
  }

  return [adresse, complement, [codePostal, ville].filter(Boolean).join(" "), region, pays].filter(Boolean);
}

export function buildContactBlock(contact: Contact, localeValue?: unknown): string {
  const lines = [
    [get(contact, "prenom"), get(contact, "nom")].filter(Boolean).join(" "),
    get(contact, "organisation"),
    get(contact, "fonction"),
    ...formatContactAddressLines(contact, localeValue),
  ];
  return lines.filter((line) => line.trim() !== "").join("\n");
}

/** Libellé court d'un contact pour une liste de résultats / un sélecteur. */
export function contactLabel(contact: Contact): string {
  const nom = typeof contact.nom === "string" ? contact.nom : "";
  const organisation = typeof contact.organisation === "string" ? contact.organisation : "";
  return organisation ? `${nom || "—"} — ${organisation}` : nom || "—";
}

/** Nom stable utilisé dans le dossier de soumission : organisation, puis
 * prénom + nom, conformément au choix explicite de l'utilisatrice. */
export function submissionRecipientLabel(contact: Contact): string {
  const organisation = get(contact, "organisation");
  if (organisation) return organisation;
  return [get(contact, "prenom"), get(contact, "nom")].filter(Boolean).join(" ");
}
