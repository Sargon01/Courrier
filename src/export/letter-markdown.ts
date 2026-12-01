export type LetterRun = { text: string; bold: boolean; italic: boolean; strike: boolean };

type Style = "bold" | "italic" | "strike";
type Delimiter = {
  marker: string;
  remaining: number;
  canOpen: boolean;
  canClose: boolean;
  opening: Style[];
  closing: Style[];
};
type Token = string | Delimiter;

const punctuation = /[\p{P}\p{S}]/u;

function delimiter(marker: string, length: number, previous: string, next: string): Delimiter {
  const previousSpace = /\s/u.test(previous);
  const nextSpace = /\s/u.test(next);
  const previousPunctuation = punctuation.test(previous);
  const nextPunctuation = punctuation.test(next);
  const left = !nextSpace && (!nextPunctuation || previousSpace || previousPunctuation);
  const right = !previousSpace && (!previousPunctuation || nextSpace || nextPunctuation);
  return {
    marker, remaining: length,
    canOpen: left && (marker !== "_" || !right || previousPunctuation),
    canClose: right && (marker !== "_" || !left || nextPunctuation),
    opening: [], closing: [],
  };
}

function canPair(open: Delimiter, close: Delimiter): boolean {
  if (open.marker !== close.marker || !open.remaining) return false;
  if (open.marker === "~") return open.remaining === 2 && close.remaining === 2;
  return !(open.canClose || close.canOpen)
    || (open.remaining + close.remaining) % 3 !== 0
    || (open.remaining % 3 === 0 && close.remaining % 3 === 0);
}

/** Visible formatting shared by the print fragment and the Word runs. */
export function letterRuns(markdown: string, linksAsText = false): LetterRun[] {
  const text = markdown.replace(/\r\n?/gu, "\n");
  const tokens: Token[] = [];
  const openers: Delimiter[] = [];
  let cursor = 0;
  const syntax = /\\(?:[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]|(?=\n))|\[[^\]\n]*\]\([^\n)]*\)|\*+|_+|~+/gu;
  for (let match = syntax.exec(text); match !== null; match = syntax.exec(text)) {
    const [raw] = match;
    const index = match.index;
    tokens.push(text.slice(cursor, index));
    cursor = index + raw.length;
    if (raw.startsWith("\\")) {
      tokens.push(raw.slice(1));
      continue;
    }
    if (raw.startsWith("[")) {
      const middle = raw.indexOf("](");
      tokens.push(linksAsText ? `${raw.slice(1, middle)} (${raw.slice(middle + 2, -1)})` : raw);
      continue;
    }
    if (raw[0] === "~" && raw.length !== 2) {
      tokens.push(raw);
      continue;
    }
    const token = delimiter(raw[0], raw.length, text[index - 1] ?? " ", text[cursor] ?? " ");
    tokens.push(token);
    if (token.canClose) {
      while (token.remaining > 0) {
        let index = openers.length - 1;
        while (index >= 0 && !canPair(openers[index], token)) index--;
        if (index < 0) break;
        const open = openers[index];
        const size = Math.min(open.remaining, token.remaining) >= 2 ? 2 : 1;
        const style = token.marker === "~" ? "strike" : size === 2 ? "bold" : "italic";
        open.remaining -= size;
        token.remaining -= size;
        open.opening.push(style);
        token.closing.push(style);
        openers.length = index + (open.remaining ? 1 : 0);
      }
    }
    if (token.canOpen && token.remaining) openers.push(token);
  }
  tokens.push(text.slice(cursor));

  const runs: LetterRun[] = [];
  const active = { bold: 0, italic: 0, strike: 0 };
  const append = (text: string) => {
    if (!text) return;
    const bold = active.bold > 0;
    const italic = active.italic > 0;
    const strike = active.strike > 0;
    const previous = runs[runs.length - 1];
    if (previous && previous.bold === bold && previous.italic === italic && previous.strike === strike) previous.text += text;
    else runs.push({ text, bold, italic, strike });
  };
  for (const token of tokens) {
    if (typeof token === "string") {
      append(token);
      continue;
    }
    for (const style of token.closing) active[style]--;
    append(token.marker.repeat(token.remaining));
    for (const style of token.opening) active[style]++;
  }
  return runs;
}

export function buildBodyParagraphBlocks(bodyRaw: string): string[] {
  return bodyRaw.replace(/\r\n?/gu, "\n").split(/\n[ \t]*\n/u).map(block => block.trim()).filter(Boolean);
}

export const bulletLine = /^([ \t]*)[-+*][ \t]+(.*)$/u;
export const numberedLine = /^[ \t]*\d+[.)][ \t]+(.*)$/u;
export const quoteLine = /^>[ \t]?/gmu;
