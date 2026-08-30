import { FORMULES_APPEL, FORMULES_POLITESSE } from "../constants.js";
import type { LetterLocale, LetterProfile } from "../types.js";
import { resolveLetterLocale } from "./letter-locale.js";

export const LETTER_PROFILES: Readonly<Record<LetterLocale, LetterProfile>> = {
  "fr-FR": {
    locale: "fr-FR",
    label: "France — français",
    country: "France",
    language: "Français",
    defaultSubjectPrefix: "Objet :",
    referencePrefix: "Réf. :",
    attachmentsPrefix: "PJ :",
    handledByPrefix: "Dossier suivi par :",
    underCoverPrefix: "S/C de ",
    noteLabels: { from: "DE :", to: "À :", date: "DATE :", subject: "OBJET :" },
    salutations: FORMULES_APPEL,
    closings: FORMULES_POLITESSE,
  },
  "en-GB": {
    locale: "en-GB",
    label: "Royaume-Uni — anglais",
    country: "Royaume-Uni",
    language: "Anglais",
    defaultSubjectPrefix: "Re:",
    referencePrefix: "Ref:",
    attachmentsPrefix: "Encl.:",
    handledByPrefix: "Contact:",
    underCoverPrefix: "Through:",
    noteLabels: { from: "FROM:", to: "TO:", date: "DATE:", subject: "SUBJECT:" },
    salutations: ["Dear Sir or Madam,", "Dear Madam,", "Dear Sir,"],
    closings: ["Yours faithfully,", "Yours sincerely,", "Kind regards,"],
  },
  "en-US": {
    locale: "en-US",
    label: "États-Unis — anglais",
    country: "États-Unis",
    language: "Anglais",
    defaultSubjectPrefix: "Re:",
    referencePrefix: "Ref:",
    attachmentsPrefix: "Enclosures:",
    handledByPrefix: "Contact:",
    underCoverPrefix: "Through:",
    noteLabels: { from: "FROM:", to: "TO:", date: "DATE:", subject: "SUBJECT:" },
    salutations: ["Dear Sir or Madam:", "Dear Ms. Smith:", "Dear Mr. Smith:"],
    closings: ["Sincerely,", "Respectfully,", "Best regards,"],
  },
  "de-DE": {
    locale: "de-DE",
    label: "Allemagne — allemand",
    country: "Allemagne",
    language: "Allemand",
    defaultSubjectPrefix: null,
    referencePrefix: "Zeichen:",
    attachmentsPrefix: "Anlagen:",
    handledByPrefix: "Kontakt:",
    underCoverPrefix: "Über:",
    noteLabels: { from: "VON:", to: "AN:", date: "DATUM:", subject: "THEMA:" },
    salutations: ["Sehr geehrte Damen und Herren,", "Sehr geehrte Frau …,", "Sehr geehrter Herr …,"],
    closings: ["Mit freundlichen Grüßen", "Freundliche Grüße"],
  },
  "es-ES": {
    locale: "es-ES",
    label: "Espagne — espagnol",
    country: "Espagne",
    language: "Espagnol",
    defaultSubjectPrefix: "Asunto:",
    referencePrefix: "Ref.:",
    attachmentsPrefix: "Adjuntos:",
    handledByPrefix: "Contacto:",
    underCoverPrefix: "Por conducto de:",
    noteLabels: { from: "DE:", to: "PARA:", date: "FECHA:", subject: "ASUNTO:" },
    salutations: ["Estimados señores:", "Estimada señora:", "Estimado señor:"],
    closings: ["Atentamente,", "Saludos cordiales,", "Reciba un cordial saludo."],
  },
  "tr-TR": {
    locale: "tr-TR",
    label: "Turquie — turc",
    country: "Turquie",
    language: "Turc",
    defaultSubjectPrefix: "Konu:",
    referencePrefix: "Sayı:",
    attachmentsPrefix: "Ek:",
    handledByPrefix: "İrtibat:",
    underCoverPrefix: "Aracılığıyla:",
    noteLabels: { from: "KİMDEN:", to: "KİME:", date: "TARİH:", subject: "KONU:" },
    salutations: ["Sayın Yetkili,", "Sayın …,"],
    closings: ["Saygılarımla,", "İyi çalışmalar dilerim."],
  },
};

export function getLetterProfile(value: unknown): LetterProfile {
  return LETTER_PROFILES[resolveLetterLocale(value)];
}

export function formatPlaceDateLine(place: string, dateText: string, localeValue: unknown): string {
  const profile = getLetterProfile(localeValue);
  const trimmedPlace = place.trim();
  const trimmedDate = dateText.trim();
  if (profile.locale === "fr-FR") {
    if (trimmedPlace && trimmedDate) return `Fait à ${trimmedPlace}, le ${trimmedDate}`;
    if (trimmedPlace) return `Fait à ${trimmedPlace}`;
    if (trimmedDate) return `Le ${trimmedDate}`;
    return "";
  }
  return [trimmedPlace, trimmedDate].filter(Boolean).join(", ");
}

export function formatLetterDate(date: Date, localeValue: unknown): string {
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(resolveLetterLocale(localeValue), {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}
