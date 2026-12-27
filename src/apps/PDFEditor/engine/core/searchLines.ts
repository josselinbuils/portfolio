import { type Frame } from '../../types/Geometry';
import { type TextLine } from '../../types/Text';
import { getLettersFrame } from '../../utils/getLettersFrame';

const simplifiedLetters = new Map<string, string>();

/** Ignores the case, the accents, and the ends of lines, words cut in two included. */
export function searchLines(lines: TextLine[], query: string): Frame[][] {
  const wantedText = simplify(query.trim().replace(/\s+/g, ' '));

  if (wantedText === '') {
    return [];
  }
  /** Line and letter of each character of the text. */
  const places: { letter: number; line: number }[] = [];
  let text = '';

  lines.forEach(({ letters, separator }, line) => {
    letters.forEach((item, letter) => {
      const simplifiedLetter = simplify(item.text);

      if (simplifiedLetter === ' ' && (text === '' || text.endsWith(' '))) {
        return;
      }
      for (let index = 0; index < simplifiedLetter.length; index++) {
        places.push({ letter, line });
      }
      text += simplifiedLetter;
    });

    const nextLetter = lines.at(line + 1)?.letters[0].text;

    if (
      separator === '\n' &&
      text.endsWith('-') &&
      nextLetter !== nextLetter?.toUpperCase()
    ) {
      text = text.slice(0, -1);
      places.pop();
    } else if (!text.endsWith(' ')) {
      text += ' ';
      places.push({ letter: letters.length - 1, line });
    }
  });

  const matches: Frame[][] = [];

  for (
    let start = text.indexOf(wantedText);
    start !== -1;
    start = text.indexOf(wantedText, start + wantedText.length)
  ) {
    const first = places[start];
    const last = places[start + wantedText.length - 1];

    matches.push(
      lines
        .slice(first.line, last.line + 1)
        .map((line, index) =>
          getLettersFrame(
            line,
            index === 0 ? first.letter : 0,
            index === last.line - first.line
              ? last.letter
              : line.letters.length - 1,
          ),
        ),
    );
  }
  return matches;
}

/** In lower case and without accents. A ligature becomes several letters. */
function simplify(letter: string): string {
  let simplifiedLetter = simplifiedLetters.get(letter);

  if (simplifiedLetter === undefined) {
    simplifiedLetter = letter
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/\s/g, ' ');
    simplifiedLetters.set(letter, simplifiedLetter);
  }
  return simplifiedLetter;
}
