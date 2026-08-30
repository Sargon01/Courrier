import { resolveLetterLocale } from "../services/letter-locale.js";
import { cleanFrenchTypography } from "./french-typography.js";

export function cleanLetterTypography(text: string | null | undefined, localeValue: unknown): string {
  if (!text) return "";
  return resolveLetterLocale(localeValue) === "fr-FR" ? cleanFrenchTypography(text) : text;
}
