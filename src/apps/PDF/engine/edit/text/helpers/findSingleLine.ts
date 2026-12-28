import { type TextLine } from '../../../../types/Text';
import {
  findParagraph,
  isContinued,
  isPlain,
  type Paragraph,
  startsWithMarker,
} from './findParagraph';
import { type Row } from './readRows';

/** Of the lines around that are looked at, the nearest ones first. */
const MAX_ROWS = 40;

/** All these are compared to the size of the letters. */
const CENTER_TOLERANCE = 2;
const MAX_INDENT = 5;
/** Under a title, compared to the usual spacing of the lines. */
const MAX_HEADING_GAP = 2;
/** Between the lines of a same text, at most. */
const MAX_SPACING = 1.7;
const PLACE_TOLERANCE = 0.22;
const SIZE_TOLERANCE = 0.03;

/** Unlike the number of a page. */
const LETTERS = /\p{L}{2}/u;

/**
 * A line on its own in a column of text, as a paragraph that would go on under
 * it: up to the edge of the nearest paragraph, or to the one of the page for a
 * title with nothing on its right. Nothing for the other lines, such as a
 * label, a cell of a table or a centered title.
 */
export function findSingleLine(
  rows: Row[],
  line: TextLine,
): Paragraph | undefined {
  const row = rows.find((other) => other.line === line);
  const column =
    row && isPlain(row) && LETTERS.test(row.text) && findColumn(rows, row);

  if (!column) {
    return undefined;
  }
  const { size, start } = row;
  const [firstRow] = column.rows;
  const isTitle =
    !isSameSize(row, firstRow) || row.fonts.isDisjointFrom(firstRow.fonts);
  const isFree = !rows.some(
    (other) =>
      other.start >= row.end && Math.abs(other.baseline - row.baseline) < size,
  );
  const end =
    isTitle && isFree
      ? Math.max(...rows.map((other) => other.end))
      : column.end;

  if (
    isCentered(row, column) ||
    isHeader(rows, row, column) ||
    goesOn(rows, row, end)
  ) {
    return undefined;
  }
  const hasOwnMarker = startsWithMarker(row.text);
  // The first line of a paragraph can start further than the next ones
  const isFirst =
    !isTitle &&
    !column.hasMarker &&
    Math.abs(start - firstRow.start) <= PLACE_TOLERANCE * size;
  const nextStart = isFirst ? column.start : start;

  return {
    alignment: isTitle ? 'left' : column.alignment,
    end,
    hasMarker: hasOwnMarker,
    rows: [row],
    spacing: (column.spacing * size) / firstRow.size,
    start: hasOwnMarker ? getTextStart(row) : nextStart,
  };
}

/** The nearest paragraph that starts at the same place, or a bit before. */
function findColumn(rows: Row[], row: Row): Paragraph | undefined {
  const tolerance = PLACE_TOLERANCE * row.size;

  return rows
    .filter((other) => other.start < row.end && other.end > row.start)
    .toSorted(
      (a, b) =>
        Math.abs(a.baseline - row.baseline) -
        Math.abs(b.baseline - row.baseline),
    )
    .slice(0, MAX_ROWS)
    .values()
    .map((other) => findParagraph(rows, other.line))
    .find((paragraph) => {
      if (!paragraph || !['justify', 'left'].includes(paragraph.alignment)) {
        return false;
      }
      const start = getLeft(paragraph);

      return (
        row.start >= start - tolerance &&
        row.start <= start + MAX_INDENT * row.size &&
        row.end <= paragraph.end + tolerance
      );
    });
}

function getLeft({ rows, start }: Paragraph): number {
  return Math.min(start, rows[0].start);
}

function getTextStart({ line, start }: Row): number {
  const { letters } = line;
  const first = letters.findIndex(({ text }) => text.trim() !== '');
  const blank = letters.findIndex(
    ({ text }, index) => index > first && text.trim() === '',
  );
  const next = letters.find(
    ({ text }, index) => index > blank && text.trim() !== '',
  );

  return blank === -1 || !next
    ? start
    : start + next.start - letters[first].start;
}

/** Whether its text goes on in another line, in a paragraph that was not recognized. */
function goesOn(rows: Row[], row: Row, end: number): boolean {
  const isFollowedBy = (upper: Row, lower: Row) => {
    const spacing = (lower.baseline - upper.baseline) / row.size;

    return (
      spacing > 0.5 &&
      spacing <= MAX_SPACING &&
      isSameSize(upper, lower) &&
      !upper.fonts.isDisjointFrom(lower.fonts) &&
      upper.start < lower.end &&
      lower.start < upper.end &&
      !startsWithMarker(lower.text) &&
      (isContinued(upper, lower) ||
        // The first word had no room left on the line
        end - upper.end < upper.spaceWidth + lower.firstWordWidth)
    );
  };

  return rows.some(
    (other) => isFollowedBy(other, row) || isFollowedBy(row, other),
  );
}

function isCentered({ end, size, start }: Row, column: Paragraph): boolean {
  const left = start - getLeft(column);

  return (
    left > size && Math.abs(left - (column.end - end)) < CENTER_TOLERANCE * size
  );
}

/** At the top of the page, next to another text or far from the next one, unless it is larger. */
function isHeader(
  rows: Row[],
  row: Row,
  { rows: [firstRow], spacing }: Paragraph,
): boolean {
  const others = rows.filter((other) => other !== row);
  const nextRows = others.filter(
    (other) => other.baseline > row.baseline + row.size / 2,
  );
  const nextBaseline = Math.min(...nextRows.map(({ baseline }) => baseline));

  return (
    row.size <= firstRow.size * (1 + SIZE_TOLERANCE) &&
    others.every((other) => other.baseline > row.baseline - row.size / 2) &&
    (nextRows.length < others.length ||
      nextBaseline - row.baseline > MAX_HEADING_GAP * spacing)
  );
}

function isSameSize(a: Row, b: Row): boolean {
  return Math.abs(a.size / b.size - 1) <= SIZE_TOLERANCE;
}
