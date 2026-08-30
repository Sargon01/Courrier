import type { LetterLayoutProfile, ZonedLetterLayout } from "../types.js";

export interface ResolvedPageGeometry {
  widthMm: number;
  heightMm: number;
  topMm: number;
  rightMm: number;
  bottomMm: number;
  leftMm: number;
  contentWidthMm: number;
}

export interface ResolvedZonedGeometry {
  senderWidthMm: number;
  recipientWidthMm: number;
  middleWidthMm: number;
}

export function mmToTwips(mm: number): number {
  return Math.round((mm / 25.4) * 1440);
}

export function twipsToMm(twips: number): number {
  return (twips / 1440) * 25.4;
}

export function resolvePageGeometry(layout: LetterLayoutProfile, marginDxa: string): ResolvedPageGeometry {
  const margins = layout.margins.mode === "fixed"
    ? layout.margins
    : (() => {
        const parsed = Number(marginDxa);
        const value = Number.isFinite(parsed) && parsed > 0 ? twipsToMm(parsed) : layout.margins.fallbackMm;
        return { topMm: value, rightMm: value, bottomMm: value, leftMm: value };
      })();
  return {
    widthMm: layout.page.widthMm,
    heightMm: layout.page.heightMm,
    topMm: margins.topMm,
    rightMm: margins.rightMm,
    bottomMm: margins.bottomMm,
    leftMm: margins.leftMm,
    contentWidthMm: Math.max(0, layout.page.widthMm - margins.leftMm - margins.rightMm),
  };
}

export function resolveZonedGeometry(layout: ZonedLetterLayout, page: ResolvedPageGeometry): ResolvedZonedGeometry {
  const senderWidthMm = Math.min(Math.max(0, layout.sender.widthMm), page.contentWidthMm);
  const remainingAfterSender = Math.max(0, page.contentWidthMm - senderWidthMm);
  const recipientWidthMm = Math.min(Math.max(0, layout.recipient.widthMm), remainingAfterSender);
  return {
    senderWidthMm,
    recipientWidthMm,
    middleWidthMm: Math.max(0, remainingAfterSender - recipientWidthMm),
  };
}
