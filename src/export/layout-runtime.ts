import { twipsToMm } from "./layout-geometry.js";
import type { LetterLayoutProfile, TemplateStyle } from "../types.js";

export interface EffectiveBodyLayout {
  align: "left" | "both";
  firstLineIndentMm: number;
  paragraphGapMm: number;
  blankLineBetweenParagraphs: boolean;
}

export interface EffectiveLetterFont {
  family: string;
  sizePt: number;
  sizeHalfPoints: string;
}

export function resolveEffectiveBodyLayout(layout: LetterLayoutProfile, templateStyle: TemplateStyle): EffectiveBodyLayout {
  return {
    align: layout.body.align === "template" ? templateStyle.align : layout.body.align,
    firstLineIndentMm: layout.body.firstLineIndentMm === "template"
      ? (templateStyle.alinea ? twipsToMm(567) : 0)
      : layout.body.firstLineIndentMm,
    paragraphGapMm: layout.body.paragraphGapMm === "template"
      ? twipsToMm(templateStyle.paraSpacingAfter)
      : layout.body.paragraphGapMm,
    blankLineBetweenParagraphs: layout.body.blankLineBetweenParagraphs === "template"
      ? templateStyle.bodyBlankLine
      : layout.body.blankLineBetweenParagraphs,
  };
}

export function resolveEffectiveLetterFont(layout: LetterLayoutProfile, userFamily: string, userHalfPoints: string): EffectiveLetterFont {
  if (layout.font.mode === "fixed") {
    return { family: layout.font.family, sizePt: layout.font.sizePt, sizeHalfPoints: String(layout.font.sizePt * 2) };
  }
  const parsed = Number.parseInt(userHalfPoints, 10);
  const sizeHalfPoints = Number.isInteger(parsed) && parsed > 0 ? parsed : 22;
  return { family: userFamily.trim() || "Garamond", sizePt: sizeHalfPoints / 2, sizeHalfPoints: String(sizeHalfPoints) };
}

export function splitFirstLineBlock(value: string): { firstLine: string; remainingLines: string } {
  const lines = value.split(/\r?\n/);
  while (lines.length > 0 && !lines[0].trim()) lines.shift();
  while (lines.length > 0 && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length === 0) return { firstLine: "", remainingLines: "" };
  return { firstLine: lines[0], remainingLines: lines.slice(1).join("\n") };
}
