import { type TextLine } from '../../../../types/Text';
import { getMedian } from './getMedian';
import { type Row } from './readRows';

export type Alignment = 'center' | 'justify' | 'left' | 'right';

/** Lines whose words go from one to the next, in order. Places are along the lines. */
export type Paragraph = {
  alignment: Alignment;
  /** Of the lines after the first one, `start` and `end` being what the longest words can reach. */
  end: number;
  /** It starts with a bullet or a number. */
  hasMarker: boolean;
  rows: Row[];
  /** Between two lines. */
  spacing: number;
  start: number;
};

type Range = {
  alignment: 'center' | 'left' | 'right';
  first: number;
  last: number;
};

/** All these are compared to the size of the letters. */
const MAX_SPACING = 2.5;
const MIN_SPACING = 0.8;
/** Between the ends of justified lines, whose last sign can go further. */
const END_TOLERANCE = 0.2;
const PLACE_TOLERANCE = 0.12;
/** Some letters go before the start of their line, such as a slanted f. */
const START_TOLERANCE = 0.22;
const MAX_INTRUSION = 0.6;
/** Between two lines that a formula spreads, compared to the usual one. */
const MAX_SPREAD = 1.5;
const SPACING_TOLERANCE = 0.12;
const SIZE_TOLERANCE = 0.03;
/** Shorter lines are rather the ones of a table or of a list of names. */
const MIN_WIDTH = 8;

/** Under the end of the longest lines, where the others end too in a text that is not justified. */
const RAGGED_WIDTH = 5;

/** Part of the lines that end at the same place in a justified text. */
const MIN_JUSTIFIED_PART = 0.7;
/** Part of the lines that start in the middle of a sentence. */
const MIN_CONTINUED_PART = 0.3;
/** Part of the words made of letters only: fewer in code and formulas. */
const MIN_WORDS_PART = 0.7;
/** Part of them without a capital letter: fewer in names, titles and tables. */
const MIN_SMALL_WORDS_PART = 0.4;
/** For a justified text of which no line starts in the middle of a sentence. */
const MIN_WORDS = 6;

const BULLET = /^[*·•‣▪▫■□●○◦\uF000-\uF0FF](?:\s|$)/u;
/** Of a list too, unless it is in the middle of a sentence. */
const DASH = /^[–—\u2212-](?:\s|$)/u;
const NUMBER = /^(?:\(?(?:\d{1,3}|[a-z]|[ivxl]{1,5})[.)]|\[\d+\])(?:\s|$)/u;
/** Of a table of contents. */
const LEADER = /(?:\.\s?){4,}|…{2,}|_{4,}/u;
/** Its letters are not separated by words. */
const NO_SPACES =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const CONTINUED_START = /^["'“‘«([]*\p{Ll}/u;
const NUMERIC = /^[^\p{L}]*\d[^\p{L}]*$/u;
const WORD = /^["'“‘«([]*\p{L}[\p{L}\p{M}\p{Pd}'’/.]*[\]"'”’»).,;:!?\d]*$/u;
const SENTENCE_END = /[.!?:;][\]"'”’»)]*$/u;

/** Nothing when it is not sure that the line belongs to a paragraph. */
export function findParagraph(
  rows: Row[],
  line: TextLine,
): Paragraph | undefined {
  const row = rows.find((other) => other.line === line);

  if (!row) {
    return undefined;
  }
  const chain = findChain(rows, row);
  const index = chain.indexOf(row);

  // The first ones win when they have as many lines
  return [
    ...getSideRanges(chain, index),
    getEqualRange(chain, index, 'right'),
    getEqualRange(chain, index, 'center'),
  ]
    .map((range) => toParagraph(rows, chain, range, index))
    .filter((paragraph) => paragraph !== undefined)
    .toSorted((a, b) => b.rows.length - a.rows.length)
    .at(0);
}

/** Whether a sentence goes from a line to the next. */
export function isContinued(upper: Row, lower: Row): boolean {
  return CONTINUED_START.test(lower.text) && !SENTENCE_END.test(upper.text);
}

/** Whether it is made of words that follow each other. */
export function isPlain({ hasGap, isPart, text }: Row): boolean {
  return !hasGap && !isPart && !LEADER.test(text) && !NO_SPACES.test(text);
}

export function startsWithMarker(text: string): boolean {
  return [BULLET, DASH, NUMBER].some((marker) => marker.test(text));
}

function canFollow(upper: Row, lower: Row): boolean {
  const spacing = (lower.baseline - upper.baseline) / upper.size;

  return (
    Math.abs(lower.size / upper.size - 1) <= SIZE_TOLERANCE &&
    spacing >= MIN_SPACING &&
    spacing <= MAX_SPACING &&
    !upper.fonts.isDisjointFrom(lower.fonts) &&
    [upper, lower].every(isPlain)
  );
}

/** The lines above and below at the same distance from each other, that could follow each other. */
function findChain(rows: Row[], row: Row): Row[] {
  const getSpacing = (upper: Row | undefined, lower: Row | undefined) =>
    upper && lower && canFollow(upper, lower)
      ? lower.baseline - upper.baseline
      : Infinity;
  /** The space above and below, unless they are not lines that could follow each other. */
  const getMinSpacing = (item: Row) =>
    Math.min(
      getSpacing(findNearest(rows, item, -1), item),
      getSpacing(item, findNearest(rows, item, 1)),
    );
  const chain = [row];

  for (const direction of [-1, 1] as const) {
    for (;;) {
      const current = chain.at(direction === 1 ? -1 : 0)!;
      const next = findNearest(rows, current, direction);

      if (
        !next ||
        findNearest(rows, next, direction === 1 ? -1 : 1) !== current
      ) {
        break;
      }
      const spacing =
        direction === 1 ? getSpacing(current, next) : getSpacing(next, current);

      if (
        spacing >
        Math.min(getMinSpacing(current), getMinSpacing(next)) +
          SPACING_TOLERANCE * row.size
      ) {
        break;
      }
      if (spacing === Infinity) {
        break;
      }
      if (direction === 1) {
        chain.push(next);
      } else {
        chain.unshift(next);
      }
    }
  }
  return chain;
}

/** The nearest line above or below. */
function findNearest(
  rows: Row[],
  row: Row,
  direction: -1 | 1,
): Row | undefined {
  return rows
    .filter(
      (other) =>
        (other.baseline - row.baseline) * direction > row.size * 0.3 &&
        other.start < row.end &&
        other.end > row.start,
    )
    .reduce<Row | undefined>(
      (nearest, other) =>
        nearest && (nearest.baseline - other.baseline) * direction <= 0
          ? nearest
          : other,
      undefined,
    );
}

function getEqualRange(
  chain: Row[],
  index: number,
  alignment: 'center' | 'right',
): Range {
  const getPlace = ({ end, start }: Row) =>
    alignment === 'right' ? end : (start + end) / 2;
  const isAligned = (row: Row | undefined) =>
    row !== undefined &&
    Math.abs(getPlace(row) - getPlace(chain[index])) <=
      PLACE_TOLERANCE * row.size;
  let first = index;
  let last = index;

  while (first > 0 && isAligned(chain[first - 1])) {
    first--;
  }
  while (isAligned(chain.at(last + 1))) {
    last++;
  }
  return { alignment, first, last };
}

/** The one of the longest line around, unless the first word of a line would then go on the previous one. */
function getRaggedEnd(rows: Row[], longRows: Row[]): number {
  const maxEnd = Math.min(
    ...rows
      .slice(1)
      .map(
        ({ firstWordWidth }, index) =>
          rows[index].end + rows[index].spaceWidth + firstWordWidth,
      ),
  );

  return Math.max(
    ...rows.map(({ end }) => end),
    ...longRows.map(({ end }) => end).filter((end) => end < maxEnd),
  );
}

/** The lines that start at the same place, the first one being possibly further or before. */
function getSideRanges(chain: Row[], index: number): Range[] {
  const getRange = (start: number): Range => {
    let first = index;
    let last = index;

    if (isAt(chain[index], start)) {
      while (first > 0 && isAt(chain[first - 1], start)) {
        first--;
      }
      // The first line can start elsewhere
      if (first > 0) {
        first--;
      }
    }
    while (isAt(chain.at(last + 1), start)) {
      last++;
    }
    return { alignment: 'left', first, last };
  };
  const next = chain.at(index + 1);

  return [
    getRange(chain[index].start),
    ...(next && !isAt(next, chain[index].start) ? [getRange(next.start)] : []),
  ];
}

function getSpacings(rows: Row[]): number[] {
  return rows
    .slice(1)
    .map(({ baseline }, index) => baseline - rows[index].baseline);
}

/** Where most lines end, if it is the same place. */
function getUsualEnd(rows: Row[]): number | undefined {
  return rows
    .map(({ end, size }) => ({
      count: rows.filter(
        (row) => Math.abs(row.end - end) <= END_TOLERANCE * size,
      ).length,
      end,
      isPassed: rows.some((row) => row.end - end > 2 * END_TOLERANCE * size),
    }))
    .filter(
      ({ count, isPassed }) =>
        !isPassed && count >= Math.max(2, rows.length * 0.5),
    )
    .toSorted((a, b) => b.count - a.count)
    .at(0)?.end;
}

/** Whether another text is between the lines, such as a part of a formula. */
function hasIntruder(rows: Row[], paragraphRows: Row[]): boolean {
  const start = Math.min(...paragraphRows.map((row) => row.start));
  const end = Math.max(...paragraphRows.map((row) => row.end));
  const { baseline, size } = paragraphRows[0];
  const lastBaseline = paragraphRows[paragraphRows.length - 1].baseline;

  return rows.some(
    (row) =>
      !paragraphRows.includes(row) &&
      row.start < end &&
      row.end > start &&
      row.baseline > baseline - MAX_INTRUSION * size &&
      row.baseline < lastBaseline + MAX_INTRUSION * size,
  );
}

function isAt(row: Row | undefined, start: number): boolean {
  return (
    row !== undefined &&
    Math.abs(row.start - start) <= START_TOLERANCE * row.size
  );
}

/** Whether the text looks like sentences that go from a line to the next. */
function isProse(rows: Row[], isJustified: boolean): boolean {
  const tokens = rows
    .flatMap(({ text }) => text.split(/\s+/))
    .filter((token) => !NUMERIC.test(token));
  const words = tokens.filter((token) => WORD.test(token));
  const smallWords = words.filter((word) => CONTINUED_START.test(word));
  const continuedCount = rows
    .slice(1)
    .filter((row, index) => isContinued(rows[index], row)).length;

  return (
    words.length >= tokens.length * MIN_WORDS_PART &&
    smallWords.length >= words.length * MIN_SMALL_WORDS_PART &&
    (continuedCount >= Math.max(1, (rows.length - 1) * MIN_CONTINUED_PART) ||
      (isJustified && words.length >= (rows.length - 1) * MIN_WORDS))
  );
}

/** Cuts the range where a line ends before the room that it has, then checks what is left. */
function toParagraph(
  rows: Row[],
  chain: Row[],
  { alignment, first, last }: Range,
  index: number,
): Paragraph | undefined {
  const column = chain.slice(first, last + 1);
  /** Whether its text goes on in a line that is not one of the paragraph. */
  const isIncomplete = (row: Row) =>
    row === column.at(-1) &&
    rows.some(
      (next) =>
        next.baseline > row.baseline &&
        next.baseline - row.baseline <=
          (getMedian(getSpacings(column)) ?? 0) * MAX_SPREAD &&
        Math.abs(next.size / row.size - 1) <= SIZE_TOLERANCE &&
        isAt(next, row.start) &&
        !isLast(row, next),
    );
  const width = Math.max(...column.map(({ end, start }) => end - start));
  const end = getUsualEnd(column) ?? Math.max(...column.map((row) => row.end));
  const getSlack = (row: Row) =>
    alignment === 'left' ? end - row.end : width - (row.end - row.start);
  const isLast = (row: Row, next: Row) =>
    getSlack(row) >= row.spaceWidth + next.firstWordWidth ||
    BULLET.test(next.text) ||
    [DASH, NUMBER].some(
      (marker) =>
        marker.test(next.text) &&
        (SENTENCE_END.test(row.text) ||
          column.some((other) => other !== next && marker.test(other.text))),
    );
  let from = index - first;
  let to = index - first;

  while (from > 0 && !isLast(column[from - 1], column[from])) {
    from--;
  }
  while (to < column.length - 1 && !isLast(column[to], column[to + 1])) {
    to++;
  }
  const found = column.slice(from, to + 1);
  const fullRows = found.slice(0, -1);

  if (
    fullRows.length === 0 ||
    fullRows.some((row) => row.end - row.start < MIN_WIDTH * row.size)
  ) {
    return undefined;
  }
  const { size } = found[0];
  // The last line of a centered text starts further
  const [start] = found
    .slice(1)
    .map((row) => row.start)
    .toSorted((a, b) => a - b)
    .slice(Math.floor((found.length - 2) / 2));
  const isFull = (row: Row) => Math.abs(row.end - end) <= END_TOLERANCE * size;
  const longRows = rows.filter(
    (row) =>
      row.start > start - PLACE_TOLERANCE * size &&
      row.start < start + RAGGED_WIDTH * size &&
      Math.abs(row.end - end) <= RAGGED_WIDTH * size,
  );
  const isJustified =
    alignment === 'left' &&
    longRows.length >= 2 &&
    [fullRows, longRows].every(
      (items) =>
        items.filter(isFull).length >= items.length * MIN_JUSTIFIED_PART,
    );

  const sameStartCount = found
    .slice(1)
    .filter((row, rowIndex) => isAt(row, found[rowIndex].start)).length;

  if (
    !isProse(found, isJustified) ||
    // These are rather the lines of a text whose left side is straight
    (alignment === 'right' && sameStartCount * 2 >= fullRows.length) ||
    (alignment === 'center' &&
      sameStartCount * 2 >= fullRows.length &&
      Math.abs(found.at(-1)!.start - start) < RAGGED_WIDTH * size) ||
    hasIntruder(rows, found) ||
    isIncomplete(found[found.length - 1])
  ) {
    return undefined;
  }
  const middle = (found[0].start + found[0].end) / 2;

  return {
    alignment: isJustified ? 'justify' : alignment,
    ...{
      center: { end: middle + width / 2, start: middle - width / 2 },
      left: { end: isJustified ? end : getRaggedEnd(found, longRows), start },
      right: { end, start: end - width },
    }[alignment],
    hasMarker: startsWithMarker(found[0].text),
    rows: found,
    spacing: getMedian(getSpacings(found))!,
  };
}
