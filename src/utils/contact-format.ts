import type { Contact } from "../types.js";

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
export function buildContactBlock(contact: Contact): string {
  const lines = [
    [get(contact, "prenom"), get(contact, "nom")].filter(Boolean).join(" "),
    get(contact, "organisation"),
    get(contact, "fonction"),
    get(contact, "adresse"),
    get(contact, "complement_adresse"),
    [get(contact, "code_postal"), get(contact, "ville")].filter(Boolean).join(" "),
    get(contact, "pays"),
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
