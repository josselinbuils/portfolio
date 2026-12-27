import { type Box, type Frame, type Point } from '../../types/Geometry';
import { type Letter, type TextLine } from '../../types/Text';
import { getFrameBox, type Matrix, toFrame } from './geometry';
import { type LoadedPage } from './LoadedPage';
import { type Pdfium } from './loadPdfium';

/** Place of a letter in the axes of its line, from the corner of its first letter. */
type LetterBox = {
  bottom: number;
  end: number;
  start: number;
  top: number;
};

type LineDraft = {
  boxes: LetterBox[];
  frame: Frame;
  letters: Omit<Letter, 'end' | 'start'>[];
  separator: TextLine['separator'];
};

const CONTROL_CHARACTER = /\p{Cc}/u;
/** Given to a hyphen that cuts a word at the end of a line, but also to unreadable letters. */
const HYPHEN_CODE = 2;
/** In degrees, between two letters of a line. */
const MAX_ANGLE = 2;
/** Between two letters of a line, compared to their size. */
const MAX_GAP = 1.5;
/** Part of the height that two letters of a line share, one of them being possibly an exponent. */
const MIN_OVERLAP = 0.5;
const RIGHT_TO_LEFT = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;
const UNKNOWN_CHARACTER = '\uFFFD';

/** In EPDF_PAGE_CHAR_GEOMETRY. */
const BOX_OFFSET = 16;
const FLAG_HAS_BOX = 1 << 0;
const FLAG_HAS_FRAME = 1 << 1;
const FLAGS_OFFSET = 120;
const FRAME_OFFSET = 32;
const GEOMETRY_SIZE = 132;

/**
 * Text of the page, in the order of the file. The lines are found from the
 * place of the letters, since a file can hold an object for each letter as well
 * as for a whole line.
 */
export function readTextLines(pdfium: Pdfium, page: LoadedPage): TextLine[] {
  const { matrix, textPage } = page;
  const count = pdfium.FPDFText_CountChars(textPage);
  const drafts: LineDraft[] = [];
  let spaceIndex: number | undefined;

  pdfium.withMemory((allocator) => {
    const geometries = allocator.empty(count * GEOMETRY_SIZE);

    pdfium.EPDFText_GetPageGeometry(textPage, 0, count, geometries);
    const view = pdfium.getView();

    for (let charIndex = 0; charIndex < count; charIndex++) {
      const geometry = geometries + charIndex * GEOMETRY_SIZE;
      const flags = view.getUint32(geometry + FLAGS_OFFSET, true);
      const code = pdfium.FPDFText_GetUnicode(textPage, charIndex);

      // Space or end of line that is not in the file, but guessed from a gap
      if (!(flags & (FLAG_HAS_BOX | FLAG_HAS_FRAME))) {
        spaceIndex = charIndex;
        continue;
      }
      if (isLowSurrogate(code)) {
        const letter = drafts.at(-1)?.letters.at(-1);

        if (letter) {
          letter.text += String.fromCharCode(code);
        }
        continue;
      }
      addLetter(
        drafts,
        {
          charIndex,
          text:
            code === HYPHEN_CODE &&
            pdfium.FPDFText_IsHyphen(textPage, charIndex) === 1
              ? '-'
              : toText(code),
        },
        flags & FLAG_HAS_FRAME
          ? readFrame(view, geometry + FRAME_OFFSET, matrix)
          : readBox(view, geometry + BOX_OFFSET, matrix),
        spaceIndex,
      );
      spaceIndex = undefined;
    }
  });

  return drafts
    .filter(({ letters }) => letters.some(({ text }) => text.trim() !== ''))
    .map(toLine)
    .filter((line) => isShown(line, page.box));
}

function addLetter(
  drafts: LineDraft[],
  letter: LineDraft['letters'][number],
  frame: Frame,
  spaceIndex: number | undefined,
): void {
  const draft = drafts.at(-1);
  const previous = draft?.boxes.at(-1);

  if (draft && previous) {
    const box = getLetterBox(draft.frame, frame);
    const isSameRow =
      Math.abs(Math.sin(((frame.angle - draft.frame.angle) * Math.PI) / 180)) <
        Math.sin((MAX_ANGLE * Math.PI) / 180) &&
      Math.min(box.bottom, previous.bottom) - Math.max(box.top, previous.top) >=
        MIN_OVERLAP * Math.min(frame.height, previous.bottom - previous.top);
    const gap = Math.max(box.start - previous.end, previous.start - box.end, 0);
    const size = Math.max(frame.height, frame.width);

    if (isSameRow && gap <= MAX_GAP * size) {
      if (spaceIndex !== undefined) {
        draft.letters.push({ charIndex: spaceIndex, text: ' ' });
        draft.boxes.push({
          ...previous,
          ...(box.end <= previous.start
            ? { end: previous.start, start: box.end }
            : { end: Math.max(previous.end, box.start), start: previous.end }),
        });
      }
      draft.letters.push(letter);
      draft.boxes.push(box);
      return;
    }
    if (isSameRow && box.start >= previous.end) {
      draft.separator = '\t';
    }
  }
  drafts.push({
    boxes: [{ bottom: frame.height, end: frame.width, start: 0, top: 0 }],
    frame,
    letters: [letter],
    separator: '\n',
  });
}

function getLetterBox(line: Frame, { height, width, x, y }: Frame): LetterBox {
  const { x: start, y: top } = rotate(
    { x: x - line.x, y: y - line.y },
    -line.angle,
  );
  return { bottom: top + height, end: start + width, start, top };
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code < 0xe000;
}

/** A page can keep text around the part of it that is shown. */
function isShown(line: Frame, page: Box): boolean {
  const { height, width, x, y } = getFrameBox(line);

  return x < page.width && y < page.height && x + width > 0 && y + height > 0;
}

/** Of a letter that the file tells apart from what is drawn, which has only this. */
function readBox(view: DataView, pointer: number, matrix: Matrix): Frame {
  const [left, top, right, bottom] = [0, 4, 8, 12].map((offset) =>
    view.getFloat32(pointer + offset, true),
  );
  return toFrame(
    matrix,
    { x: left, y: top },
    { x: right, y: top },
    { x: left, y: bottom },
  );
}

/** The corners are given in the order: top left, top right, bottom left, bottom right. */
function readFrame(view: DataView, pointer: number, matrix: Matrix): Frame {
  const [topLeft, topRight, bottomLeft, bottomRight] = [0, 1, 2, 3].map(
    (index): Point => ({
      x: view.getFloat32(pointer + index * 8, true),
      y: view.getFloat32(pointer + index * 8 + 4, true),
    }),
  );
  // Some fonts are drawn upside down in their own space
  const isMirrored =
    (topRight.x - topLeft.x) * (bottomLeft.y - topLeft.y) >
    (topRight.y - topLeft.y) * (bottomLeft.x - topLeft.x);

  return isMirrored
    ? toFrame(matrix, bottomLeft, bottomRight, topLeft)
    : toFrame(matrix, topLeft, topRight, bottomLeft);
}

function rotate({ x, y }: Point, angle: number): Point {
  const cos = Math.cos((angle * Math.PI) / 180);
  const sin = Math.sin((angle * Math.PI) / 180);

  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** The letters drawn as one, such as fi, each get a part of its width. */
function splitLigatures(letters: Letter[]): void {
  for (let first = 0, last = 0; first < letters.length; first = last) {
    const { end, start, text } = letters[first];

    while (
      last < letters.length &&
      letters[last].start === start &&
      letters[last].end === end
    ) {
      last++;
    }
    const ligature = letters.slice(first, last);
    const width = (end - start) / ligature.length;

    if (RIGHT_TO_LEFT.test(text)) {
      ligature.reverse();
    }
    ligature.forEach((letter, index) => {
      letter.start = start + index * width;
      letter.end = letter.start + width;
    });
  }
}

function toLine({ boxes, frame, letters, separator }: LineDraft): TextLine {
  const left = boxes.reduce((min, { start }) => Math.min(min, start), 0);
  const top = boxes.reduce((min, box) => Math.min(min, box.top), 0);
  const corner = rotate({ x: left, y: top }, frame.angle);
  const line: TextLine = {
    angle: frame.angle,
    height: boxes.reduce((max, { bottom }) => Math.max(max, bottom), 0) - top,
    id: letters[0].charIndex,
    letters: letters.map((letter, index) => ({
      ...letter,
      end: boxes[index].end - left,
      start: boxes[index].start - left,
    })),
    separator,
    width: boxes.reduce((max, { end }) => Math.max(max, end), 0) - left,
    x: frame.x + corner.x,
    y: frame.y + corner.y,
  };

  splitLigatures(line.letters);
  return line;
}

function toText(code: number): string {
  const text = code > 0x10ffff ? UNKNOWN_CHARACTER : String.fromCodePoint(code);

  // The font does not tell which letter it is
  return CONTROL_CHARACTER.test(text) ? UNKNOWN_CHARACTER : text;
}
