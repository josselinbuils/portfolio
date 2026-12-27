import { type Frame, type Point } from '../types/Geometry';
import { type TextLine } from '../types/Text';
import { getDistance, toFramePoint, toPagePoint } from './frames';
import { getLettersFrame } from './getLettersFrame';

/** Between two letters of a line, `letterIndex` being the one of the second letter. */
export type TextPlace = {
  letterIndex: number;
  lineIndex: number;
};

type LineText = Partial<Pick<TextLine, 'separator'>> &
  Pick<TextLine, 'letters'>;

/** The place of the caret after a number of characters. */
export function getCaretFrame(lines: TextLine[], offset: number): Frame {
  const { letterIndex, lineIndex } = toTextPlace(lines, offset);
  const line = lines[lineIndex];

  return {
    ...line,
    ...toPagePoint(line, { x: getOffset(line, letterIndex), y: 0 }),
    width: 0,
  };
}

/** Number of characters before the start and the end of a line. */
export function getLineRange(
  lines: TextLine[],
  lineIndex: number,
): { end: number; start: number } {
  const line = lines[lineIndex];
  const start = getLinesText([
    ...lines.slice(0, lineIndex),
    { letters: [] },
  ]).length;

  return { end: start + toTextOffset(line, getLastIndex(line)), start };
}

export function getLinesText(lines: LineText[]): string {
  return lines
    .map((line, index) =>
      index < lines.length - 1 ? getText(line) + getBreak(line) : getText(line),
    )
    .join('');
}

/** The gap between two letters that is the nearest to a point. */
export function getNearestLetterIndex(line: TextLine, point: Point): number {
  const { x } = toFramePoint(line, point);
  let nearest = 0;

  for (let index = 1; index <= getLastIndex(line); index++) {
    if (
      Math.abs(getOffset(line, index) - x) <
      Math.abs(getOffset(line, nearest) - x)
    ) {
      nearest = index;
    }
  }
  return nearest;
}

/** Number of characters before the gap that is the nearest to a point. */
export function getNearestOffset(lines: TextLine[], point: Point): number {
  const place = getNearestPlace(lines, point);

  if (!place) {
    return 0;
  }
  const { letters } = lines[place.lineIndex];

  return getLinesText([
    ...lines.slice(0, place.lineIndex),
    { letters: letters.slice(0, place.letterIndex) },
  ]).length;
}

export function getNearestPlace(
  lines: TextLine[],
  point: Point,
): TextPlace | undefined {
  if (lines.length === 0) {
    return undefined;
  }
  const distances = lines.map((line) => getDistance(line, point));
  const lineIndex = distances.indexOf(Math.min(...distances));

  return {
    letterIndex: getNearestLetterIndex(lines[lineIndex], point),
    lineIndex,
  };
}

/** A frame for each line between two places, in any order. */
export function getRangeFrames(
  lines: TextLine[],
  from: TextPlace,
  to: TextPlace,
): Frame[] {
  return getParts(lines, from, to).map(({ end, line, start }) =>
    getLettersFrame(line, start, end - 1),
  );
}

export function getRangeText(
  lines: TextLine[],
  from: TextPlace,
  to: TextPlace,
): string {
  const parts = getParts(lines, from, to);

  return parts
    .map(
      ({ end, line, start }, index) =>
        getText(line).slice(
          toTextOffset(line, start),
          toTextOffset(line, end),
        ) + (index < parts.length - 1 ? line.separator : ''),
    )
    .join('');
}

export function getText({ letters }: Pick<TextLine, 'letters'>): string {
  return letters.map(({ text }) => text).join('');
}

/** A letter can be made of several characters of the text. */
export function toLetterIndex(
  { letters }: Pick<TextLine, 'letters'>,
  textOffset: number,
): number {
  let length = 0;
  const index = letters.findIndex(({ text }) => {
    length += text.length;
    return length > textOffset;
  });
  return index === -1 ? letters.length : index;
}

export function toTextOffset(
  { letters }: Pick<TextLine, 'letters'>,
  letterIndex: number,
): number {
  return getText({ letters: letters.slice(0, letterIndex) }).length;
}

export function toTextPlace(lines: TextLine[], offset: number): TextPlace {
  let lineIndex = 0;
  let start = 0;

  while (lineIndex < lines.length - 1) {
    const line = lines[lineIndex];
    const nextStart = start + getText(line).length + getBreak(line).length;

    if (offset < nextStart) {
      break;
    }
    lineIndex++;
    start = nextStart;
  }
  return {
    letterIndex: toLetterIndex(lines[lineIndex], offset - start),
    lineIndex,
  };
}

/** Between the text of a line and the one of the next line. */
function getBreak({ separator }: LineText): string {
  return separator === '' ? '' : '\n';
}

/** The last place of the caret on a line. After its last space, it is on the next line of the paragraph. */
function getLastIndex({ letters, separator }: TextLine): number {
  return separator === '' && letters.at(-1)?.text.trim() === ''
    ? letters.length - 1
    : letters.length;
}

/** Along the line, that can be written from right to left. */
function getOffset({ letters }: TextLine, letterIndex: number): number {
  const first = letters.at(0);
  const last = letters.at(-1);

  if (!first || !last) {
    return 0;
  }
  const isFromRight = last.start < first.start;
  const letter = letters.at(letterIndex);

  if (letterIndex >= letters.length || !letter) {
    return isFromRight ? last.start : last.end;
  }
  return isFromRight ? letter.end : letter.start;
}

function getParts(
  lines: TextLine[],
  from: TextPlace,
  to: TextPlace,
): { end: number; line: TextLine; start: number }[] {
  const [first, last] = [from, to].toSorted(
    (a, b) => a.lineIndex - b.lineIndex || a.letterIndex - b.letterIndex,
  );

  return lines
    .slice(first.lineIndex, last.lineIndex + 1)
    .map((line, index) => ({
      end:
        first.lineIndex + index === last.lineIndex
          ? last.letterIndex
          : line.letters.length,
      line,
      start: index === 0 ? first.letterIndex : 0,
    }))
    .filter(({ end, start }) => end > start);
}
