import type { LetterLocale } from "../types.js";

export const DEFAULT_LETTER_LOCALE: LetterLocale = "fr-FR";

export const LETTER_LOCALES: readonly LetterLocale[] = [
  "fr-FR",
  "en-GB",
  "en-US",
  "de-DE",
  "es-ES",
  "tr-TR",
];

export function isLetterLocale(value: unknown): value is LetterLocale {
  return typeof value === "string" && LETTER_LOCALES.some((locale) => locale === value);
}

export function resolveLetterLocale(value: unknown): LetterLocale {
  return isLetterLocale(value) ? value : DEFAULT_LETTER_LOCALE;
}
