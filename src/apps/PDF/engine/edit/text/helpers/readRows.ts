import { type TextLine } from '../../../../types/Text';
import { toFramePoint } from '../../../../utils/frames';
import { type Matrix, multiply } from '../../../core/geometry';
import { type FontHandle, type PageObjectHandle } from '../../../core/handles';
import { type PageContent } from '../../content/PageContent';
import { type PageText } from '../../content/readPageText';
import { getMedian } from './getMedian';

/** A line of a page, with what tells whether its text goes on in the next one. */
export type Row = {
  /** Across the lines: larger for the next ones. */
  baseline: number;
  /** Along the lines, as `start`, without the spaces around the text. */
  end: number;
  firstWordWidth: number;
  fonts: Set<FontHandle>;
  /** Such as between two cells. The one after the bullet of a list does not count. */
  hasGap: boolean;
  /** Another line goes on right before or after it, such as a word that the file draws later. */
  isPart: boolean;
  line: TextLine;
  /** The one of most letters, in points. */
  size: number;
  spaceWidth: number;
  start: number;
  text: string;
};

type Style = { baseline: number; font: FontHandle; size: number };

/** In degrees. */
const MAX_ANGLE = 0.05;
/** Of a space that separates two cells, compared to the size of the letters, then to the other spaces. */
const MIN_GAP = 1.2;
const MIN_GAP_SPACES = 2.2;
const DEFAULT_SPACE = 0.25;
/** Between two parts of a line, compared to the size of its letters. */
const MAX_PART_GAP = 0.9;
const MAX_SHIFT = 0.3;

/** The lines of a page that are written in the same direction as a given one, which is where the places start from. */
export function readRows(
  content: PageContent,
  text: PageText,
  origin: TextLine,
): Row[] {
  const objectStyles = new Map<PageObjectHandle, Style>();
  const styles = new Map<string, Style>();
  /** The same one for the objects that look the same. */
  const getStyle = (object: PageObjectHandle): Style => {
    let style = objectStyles.get(object);

    if (!style) {
      const read = readStyle(content, text, object, origin);
      const key = [
        read.baseline.toFixed(1),
        read.font,
        read.size.toFixed(1),
      ].join(' ');

      style = styles.get(key) ?? read;
      objectStyles.set(object, style);
      styles.set(key, style);
    }
    return style;
  };

  const rows = text.lines.flatMap((line) =>
    Math.abs(line.angle - origin.angle) <= MAX_ANGLE
      ? (readRow(text, line, origin, getStyle) ?? [])
      : [],
  );

  return rows.map((row) => ({
    ...row,
    isPart: rows.some(
      (other) =>
        other !== row &&
        Math.abs(other.baseline - row.baseline) < MAX_SHIFT * row.size &&
        other.start - row.end < MAX_PART_GAP * row.size &&
        row.start - other.end < MAX_PART_GAP * row.size,
    ),
  }));
}

function readRow(
  { glyphs }: PageText,
  line: TextLine,
  origin: TextLine,
  getStyle: (object: PageObjectHandle) => Style,
): Omit<Row, 'isPart'> | undefined {
  const { letters } = line;
  const places = glyphs.get(line) ?? [];
  const isDrawn = ({ text }: { text: string }) => text.trim() !== '';
  const first = letters.findIndex(isDrawn);
  const last = letters.findLastIndex(isDrawn);
  const counts = new Map<Style, number>();
  const fonts = new Set<FontHandle>();

  for (let index = first; index <= last; index++) {
    const place = places[index];

    if (place && isDrawn(letters[index])) {
      const style = getStyle(place.object);

      fonts.add(style.font);
      counts.set(style, (counts.get(style) ?? 0) + 1);
    }
  }
  const [main] = [...counts].toSorted(([, a], [, b]) => b - a).at(0) ?? [];

  if (!main) {
    return undefined;
  }
  const { x } = toFramePoint(origin, line);
  const blanks = letters
    .map((letter, index) => ({ index, letter }))
    .filter(
      ({ index, letter }) => index > first && index < last && !isDrawn(letter),
    );
  const spaces = blanks.map(({ index }) => {
    const previous = letters.slice(0, index).findLast(isDrawn)!;
    const next = letters.slice(index).find(isDrawn)!;

    return next.start - previous.end;
  });
  const spaceWidth = getMedian(spaces) ?? main.size * DEFAULT_SPACE;
  const minGap = Math.max(main.size * MIN_GAP, spaceWidth * MIN_GAP_SPACES);

  return {
    baseline: main.baseline,
    end: x + letters[last].end,
    firstWordWidth:
      letters[(blanks.at(0)?.index ?? last + 1) - 1].end - letters[first].start,
    fonts,
    hasGap: spaces.some((space, index) => index > 0 && space > minGap),
    line,
    size: main.size,
    spaceWidth,
    start: x + letters[first].start,
    text: letters
      .slice(first, last + 1)
      .map((letter) => letter.text)
      .join(''),
  };
}

function readStyle(
  { page, pdfium }: PageContent,
  { objects }: PageText,
  object: PageObjectHandle,
  origin: TextLine,
): Style {
  const { matrix, size } = objects.get(object)!;
  const [, , c, d, x, y]: Matrix = multiply(matrix, page.matrix);

  return {
    baseline: toFramePoint(origin, { x, y }).y,
    font: pdfium.FPDFTextObj_GetFont(object),
    size: Math.hypot(c, d) * size,
  };
}
