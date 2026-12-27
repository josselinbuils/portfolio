import { type Paragraph } from './helpers/findParagraph';
import { type RowEnd } from './helpers/followRowEnds';
import { type OwnRow } from './helpers/joinRows';
import { readWords, type Word } from './helpers/readWords';
import { getPieceWidth, isBlank, type Piece } from './layoutLine';
import { isSpace, type Unit } from './readLine';

/** A line of the new text. */
export type PieceRow = {
  /** Of the line of the file whose place it takes, or more when there are more lines. */
  index: number;
  pieces: Piece[];
  /** Of the line, even if it has no letter. */
  start: number;
  /** Of each piece, along the line. */
  starts: number[];
};

export type Wrapping = Pick<
  Paragraph,
  'alignment' | 'end' | 'hasMarker' | 'start'
> & {
  /** Otherwise all the lines are cut again, as their letters have another size. */
  isSameSize: boolean;
  /** Where the lines have to end, whatever their length. */
  rowEnds?: RowEnd[];
  rows: OwnRow[];
  /** The usual one, that a justified text widens. */
  spaceWidth: number;
};

type CountedRow = PieceRow & {
  /** Of words. */
  count: number;
};

/** What a line looks like when it ends after a word. */
type Fit = {
  gapCount: number;
  /** Width of all of them. */
  gaps: number;
  /** What is left of its width. */
  slack: number;
};

/** Of the spaces of a justified line, compared to the usual one. */
const MIN_STRETCH = 0.75;
/** Same, for a last line that is as long as the others in the file, whose text goes on somewhere else. */
const MAX_LAST_STRETCH = 1.5;
/** In points, between two sums of widths. */
const TOLERANCE = 0.1;

/**
 * Cuts the text of a paragraph in lines. Those of the file that are still whole
 * stay as they are, even if they could be cut better.
 */
export function wrapPieces(pieces: Piece[], wrapping: Wrapping): PieceRow[] {
  if (wrapping.rowEnds) {
    return leaveRows(pieces, wrapping.rowEnds, wrapping);
  }
  const words = readWords(pieces, wrapping);
  const rows: PieceRow[] = [];
  let first = 0;

  do {
    const nextWords = words.slice(first);
    const { count, ...row } =
      keepRow(nextWords, rows.length, wrapping) ??
      fillRow(nextWords, rows.length, wrapping);

    rows.push(row);
    first += count;
  } while (first < words.length);

  return rows;
}

/** For a justified text, the number of words that changes the spaces the least. */
function countWords(
  words: Word[],
  fits: Fit[],
  { alignment }: Wrapping,
): number {
  if (alignment !== 'justify' || fits.length === words.length) {
    return fits.length;
  }
  const loose = Math.max(
    0,
    fits.findLastIndex(({ slack }) => slack >= -TOLERANCE),
  );
  const ownEnd = fits.findIndex(
    (_, index) => index >= loose && words[index].endedRow !== undefined,
  );

  if (ownEnd !== -1) {
    return ownEnd + 1;
  }
  const getChange = ({ gapCount, slack }: Fit) => Math.abs(slack) / gapCount;
  const isTighter =
    loose + 1 < fits.length &&
    getChange(fits[loose + 1]) < getChange(fits[loose]);

  return loose + (isTighter ? 2 : 1);
}

/** Puts as many words on a line as it can hold. */
function fillRow(words: Word[], index: number, wrapping: Wrapping): CountedRow {
  const { alignment } = wrapping;
  const { end, start } = getEdges(index, wrapping);
  const fits = getFits(words, end - start, wrapping);
  const count = countWords(words, fits, wrapping);
  const fit = fits.at(count - 1) ?? {
    gapCount: 0,
    gaps: 0,
    slack: end - start,
  };
  const shift = {
    center: fit.slack / 2,
    justify: 0,
    left: 0,
    right: fit.slack,
  };

  return placeWords(
    words.slice(0, count),
    index,
    start + shift[alignment],
    wrapping,
    getAddedSpace(fit, count === words.length, wrapping),
  );
}

/** What each space of a justified line takes. */
function getAddedSpace(
  { gapCount, slack }: Fit,
  isLast: boolean,
  { alignment, end, rows, spaceWidth }: Wrapping,
): number {
  if (alignment !== 'justify' || gapCount === 0) {
    return 0;
  }
  const space = slack / gapCount;
  const lastUnit = rows[rows.length - 1].units.findLast(
    (unit) => !isSpace(unit),
  )!;
  const isLastFull =
    Math.abs(lastUnit.start + lastUnit.width - end) < spaceWidth &&
    space < spaceWidth * (MAX_LAST_STRETCH - 1);

  return isLast && space > 0 && !isLastFull ? 0 : space;
}

function getEdges(
  index: number,
  { alignment, end, rows, start }: Wrapping,
): { end: number; start: number } {
  const hasIndent =
    index === 0 && (alignment === 'justify' || alignment === 'left');

  return { end, start: hasIndent ? rows[0].units[0].start : start };
}

/** For each of the first words, up to the last one that the line can end with. */
function getFits(
  words: Word[],
  room: number,
  { alignment, rows }: Wrapping,
): Fit[] {
  const fits: Fit[] = [];
  let advance = 0;
  let gapCount = 0;
  let gaps = 0;

  for (const word of words) {
    const hyphen = getHyphen(word, rows);
    const slack =
      room - advance - word.width - (hyphen ? getPieceWidth(hyphen) : 0);
    const shrinkage = alignment === 'justify' ? gaps * (1 - MIN_STRETCH) : 0;

    // A word that is too long for a line is alone on it
    if (fits.length > 0 && slack + shrinkage < -TOLERANCE) {
      break;
    }
    fits.push({ gapCount, gaps, slack });
    advance += word.advance;
    gapCount += word.gap > 0 ? 1 : 0;
    gaps += word.gap;
  }
  return fits;
}

function getHyphen({ endedRow }: Word, rows: OwnRow[]): Piece | undefined {
  return endedRow === undefined ? undefined : rows[endedRow].hyphen;
}

function isKept(word: Word, units: Unit[]): boolean {
  return word.pieces.every(
    (piece, index) => piece.type === 'kept' && piece.unit === units[index],
  );
}

/** Whether a word is still the first one of a line of the file. */
function isWhole(word: Word, units: Unit[]): boolean {
  return (
    isKept(word, units) &&
    (isBlank(word.pieces[word.pieces.length - 1]) ||
      word.endedRow !== undefined ||
      word.pieces.length === units.length)
  );
}

/** The line of the file that starts with these words, if it is still whole and if nothing more can go on it. */
function keepRow(
  words: Word[],
  index: number,
  wrapping: Wrapping,
): CountedRow | undefined {
  const { isSameSize, rows } = wrapping;
  const firstPiece = words.at(0)?.pieces[0];
  const ownIndex = rows.findIndex(
    ({ units }) => firstPiece?.type === 'kept' && firstPiece.unit === units[0],
  );

  if (!isSameSize || ownIndex === -1 || (ownIndex === 0) !== (index === 0)) {
    return undefined;
  }
  const { units } = rows[ownIndex];
  let count = 0;
  let length = 0;

  while (length < units.length) {
    const word = words.at(count);

    if (!word || !isKept(word, units.slice(length))) {
      return undefined;
    }
    length += word.pieces.length;
    count++;
  }
  const next = words.at(count);
  const nextUnits = rows.at(ownIndex + 1)?.units;

  if (Boolean(next) !== Boolean(nextUnits)) {
    return undefined;
  }
  if (next && nextUnits && !isWhole(next, nextUnits)) {
    const { end, start } = getEdges(index, wrapping);
    const fit = getFits(words, end - start, wrapping).at(count);

    if (fit && fit.slack >= -TOLERANCE) {
      return undefined;
    }
  }
  const row = placeWords(
    words.slice(0, count),
    index,
    units[0].start,
    wrapping,
  );

  return {
    ...row,
    starts: row.pieces.map((piece, order) =>
      piece.type === 'kept' ? piece.unit.start : row.starts[order],
    ),
  };
}

/** Each line at the place of the one of the file. */
function leaveRows(
  pieces: Piece[],
  rowEnds: RowEnd[],
  wrapping: Wrapping,
): PieceRow[] {
  const { rows } = wrapping;
  let letterCount = 0;
  const indexes = pieces.map((piece) => {
    const index = rowEnds.findIndex(({ offset }) => letterCount < offset);

    letterCount += piece.type === 'kept' ? piece.unit.letters.length : 1;
    return index === -1 ? rows.length - 1 : index;
  });

  return rows.map(({ hyphen, units }, index) => {
    const ownPieces = pieces.filter((_, order) => indexes[order] === index);
    const words = readWords(ownPieces, wrapping);
    const last = words.at(-1);

    if (last && hyphen) {
      last.endedRow = index;
    }
    const { count, ...row } = placeWords(
      words,
      index,
      units[0].start,
      wrapping,
    );
    return row;
  });
}

function placeWords(
  words: Word[],
  index: number,
  start: number,
  { rows }: Wrapping,
  addedSpace = 0,
): CountedRow {
  const pieces = words.flatMap((word) => word.pieces);
  const starts: number[] = [];
  let wordStart = start;

  for (const { advance, gap, offsets } of words) {
    starts.push(...offsets.map((offset) => wordStart + offset));
    wordStart += advance + (gap > 0 ? addedSpace : 0);
  }
  const last = words.at(-1);
  const hyphen = last && getHyphen(last, rows);
  const lastPiece = pieces.at(-1);

  if (hyphen && lastPiece) {
    pieces.push(hyphen);
    starts.push(
      starts[starts.length - 1] +
        (hyphen.type === 'kept' && lastPiece.type === 'kept'
          ? hyphen.unit.start - lastPiece.unit.start
          : getPieceWidth(lastPiece)),
    );
  }
  return { count: words.length, index, pieces, start, starts };
}
