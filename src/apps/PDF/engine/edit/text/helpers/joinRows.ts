import { type Piece } from '../layoutLine';
import { isSpace, type Unit } from '../readLine';

/** What a line of a paragraph holds. */
export type OwnRow = {
  /** Only drawn when the line ends in the middle of the word that it cuts. */
  hyphen?: Piece;
  /** The last one is the space before the next line, unless a word goes on in it. */
  units: Unit[];
};

/** Those of the compound words that go with the next one, as in short- and long-term. */
const CONJUNCTION = /^(?:and|bis|e|et|nor|o|oder|or|ou|to|u|und|y)$/iu;
const HYPHEN = /^[\u00AD\u2010-]$/u;
/** Of an address, that a line can cut anywhere. */
const ADDRESS = /:\/\/|^www\./iu;
const ADDRESS_PART = /[\d%./=?_]/u;
const DASH_END = /[^\s\d][/—–]$/u;

/**
 * Joins the lines of a paragraph, whose letters then make a single text.
 * `otherText` is the one around, that tells how some words are written.
 */
export function joinRows(
  rows: Unit[][],
  spaceWidth: number,
  otherText: string,
): OwnRow[] {
  const trimmedRows = rows.map(trimRow);

  return trimmedRows.map(({ blank, units }, index): OwnRow => {
    if (index === trimmedRows.length - 1) {
      return { units: blank ? [...units, blank] : units };
    }
    const last = units[units.length - 1];
    const [word] = getText(trimmedRows[index + 1].units).split(/\s/);
    const joint = blank
      ? 'space'
      : getJoint(getText(units).split(/\s/).at(-1)!, word, otherText);

    if (joint === 'hyphen') {
      return {
        // It is not a letter of the text
        hyphen: { type: 'kept', unit: { ...last, letters: [''] } },
        units: units.slice(0, -1),
      };
    }
    return {
      units:
        joint === 'space'
          ? [
              ...units,
              blank ?? {
                glyphs: [],
                letters: [' '],
                start: last.start + last.width,
                width: spaceWidth,
              },
            ]
          : units,
    };
  });
}

/** What is between two words, the first one being at the end of a line. */
function getJoint(
  word: string,
  next: string,
  otherText: string,
): 'hyphen' | 'none' | 'space' {
  if (ADDRESS.test(word)) {
    return ADDRESS_PART.test(next) ? 'none' : 'space';
  }
  if (DASH_END.test(word)) {
    return 'none';
  }
  if (word.length < 2 || !HYPHEN.test(word.at(-1)!)) {
    return 'space';
  }
  if (CONJUNCTION.test(next)) {
    return 'space';
  }
  const isCompound =
    word.slice(0, -1).includes('-') ||
    !/^\p{Ll}/u.test(next) ||
    !/\p{L}.$/u.test(word) ||
    otherText.includes(`${word}${next.replace(/[^\p{L}].*$/u, '')}`);

  return isCompound ? 'none' : 'hyphen';
}

function getText(units: Unit[]): string {
  return units.flatMap(({ letters }) => letters).join('');
}

/** The glyphs of the spaces around the text go with the letter beside them, but for a space at the end. */
function trimRow(units: Unit[]): { blank?: Unit; units: Unit[] } {
  const first = units.findIndex((unit) => !isSpace(unit));
  const last = units.findLastIndex((unit) => !isSpace(unit));
  const blank = units.at(last + 1);

  units[first].glyphs.unshift(
    ...units.slice(0, first).flatMap(({ glyphs }) => glyphs),
  );
  blank?.glyphs.push(...units.slice(last + 2).flatMap(({ glyphs }) => glyphs));

  return { blank, units: units.slice(first, last + 1) };
}
