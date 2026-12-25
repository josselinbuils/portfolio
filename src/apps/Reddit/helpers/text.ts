const FONT_CHARACTER = /[ -~£§°±¼½¾ßàâäçèéêëîïôöùûüŒœ’←↑→↓]/;

const REPLACEMENTS: Partial<Record<string, string>> = {
  '–': '-',
  '—': '-',
  '…': '...',
  '‘': "'",
  '“': '"',
  '”': '"',
  '´': "'",
  '×': 'x',
  '€': 'EUR',
};

export function formatNumber(value: number): string {
  if (value < 1000) {
    return String(value);
  }
  return value < 10000
    ? `${Math.floor(value / 100) / 10}k`
    : `${Math.floor(value / 1000)}k`;
}

/** Code of a subreddit, typed after 3615. */
export function getCode(subreddit: string): string {
  return subreddit.slice(2).toUpperCase();
}

/** Keeps the characters of the font: no emoji, and "?" for the other letters. */
export function toScreenText(text: string): string {
  return Array.from(text, (character) => {
    if (FONT_CHARACTER.test(character)) {
      return character;
    }
    const replacement = REPLACEMENTS[character];

    if (replacement !== undefined) {
      return replacement;
    }
    const base = character.normalize('NFD')[0];

    if (FONT_CHARACTER.test(base)) {
      return base;
    }
    return /[\p{L}\p{N}]/u.test(character) ? '?' : ' ';
  })
    .join('')
    .replace(/ +/g, ' ')
    .trim();
}

/** Cuts a text into lines, a word longer than a line being cut too. */
export function wrapText(text: string, width: number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines = [''];

    for (let word of toScreenText(paragraph).split(' ')) {
      const line = lines[lines.length - 1];

      if (line !== '' && line.length + 1 + word.length <= width) {
        lines[lines.length - 1] = `${line} ${word}`;
        continue;
      }
      if (line !== '') {
        lines.push('');
      }
      while (word.length > width) {
        lines[lines.length - 1] = word.slice(0, width);
        lines.push('');
        word = word.slice(width);
      }
      lines[lines.length - 1] = word;
    }
    return lines;
  });
}
