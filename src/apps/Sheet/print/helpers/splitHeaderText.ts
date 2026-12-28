export type HeaderParts = { center: string; left: string; right: string };

const SIDES: Record<string, keyof HeaderParts | undefined> = {
  '&C': 'center',
  '&L': 'left',
  '&R': 'right',
};
/** The name of a font can have any character. */
const TOKENS = /&"[^"]*"|&[^]|[^&]+|&/g;

export function joinHeaderText({ center, left, right }: HeaderParts): string {
  return [
    ['&L', left],
    ['&C', center],
    ['&R', right],
  ]
    .map(([code, text]) => text && code + text)
    .join('');
}

/** Texts of the three parts of a header or footer, still with their other codes. */
export function splitHeaderText(text: string): HeaderParts {
  const parts: HeaderParts = { center: '', left: '', right: '' };
  let side: keyof HeaderParts = 'center';

  for (const [token] of text.matchAll(TOKENS)) {
    const newSide = SIDES[token];

    if (newSide) {
      side = newSide;
    } else {
      parts[side] += token;
    }
  }
  return parts;
}
