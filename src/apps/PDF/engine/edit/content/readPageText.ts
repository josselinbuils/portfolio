import { type TextLine } from '../../../types/Text';
import {
  invert,
  type Matrix,
  multiply,
  transformPoint,
} from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { readTextLines } from '../../core/readTextLines';
import { hasActualText } from './marks';
import { readTextCodes, type TextCodes } from './objectMemory';
import { type PageContent, readMatrix } from './PageContent';

/** Place of the glyph that draws a letter. */
export type GlyphPlace = {
  /** In the codes of the object. */
  index: number;
  object: PageObjectHandle;
};

export type PageText = {
  /** For each letter of a line, none for a space that is only a gap. */
  glyphs: Map<TextLine, (GlyphPlace | undefined)[]>;
  lines: TextLine[];
  /** Those of the page and of its forms, whose text is read. */
  objects: Map<PageObjectHandle, TextObject>;
};

export type TextObject = TextCodes & {
  /** Letters drawn by each code: none, one or several as in fi. */
  letters: string[];
  /** To the space of the page. */
  matrix: Matrix;
  size: number;
};

/** Between the place of a letter and the one of its glyph, compared to the size of the font. */
const TOLERANCE = 0.03;

export function readFontSize(
  { pdfium }: PageContent,
  object: PageObjectHandle,
): number {
  return pdfium.withMemory((allocator) => {
    const size = allocator.empty(4);

    pdfium.FPDFTextObj_GetFontSize(object, size);
    return pdfium.readFloats(size, 1)[0];
  });
}

/** The text of a page, with the objects that draw each letter. */
export function readPageText(content: PageContent): PageText {
  const { page, pdfium } = content;
  const { textPage } = page;
  const places = new Map<number, GlyphPlace>();
  const nextIndexes = new Map<PageObjectHandle, number>();
  const formChildren = content.readFormChildren();
  const objects = new Map<PageObjectHandle, TextObject>();
  /** The letters of the objects that the file gives another text for, which are all at the same place. */
  const givenLetters = new Map<PageObjectHandle, number[]>();

  const addLetter = (
    charIndex: number,
    object: PageObjectHandle,
    index: number,
  ) => {
    const code = pdfium.FPDFText_GetUnicode(textPage, charIndex);

    places.set(charIndex, { index, object });
    objects.get(object)!.letters[index] +=
      code <= 0x10ffff ? String.fromCodePoint(code) : '';
  };
  const readObject = (object: PageObjectHandle): TextObject => {
    const formMatrix = formChildren.get(object)?.matrices.at(-1);
    const matrix = readMatrix(pdfium, object);
    const codes = readTextCodes(pdfium, object);

    return {
      ...codes,
      letters: codes.codes.map(() => ''),
      matrix: formMatrix ? multiply(matrix, formMatrix) : matrix,
      size: readFontSize(content, object),
    };
  };

  pdfium.withMemory((allocator) => {
    const count = pdfium.FPDFText_CountChars(textPage);
    const origin = allocator.empty(16);
    let inverse: Matrix | undefined;
    let last: PageObjectHandle | undefined;

    for (let charIndex = 0; charIndex < count; charIndex++) {
      const object = pdfium.FPDFText_GetTextObject(textPage, charIndex);

      if (!object || pdfium.FPDFText_IsGenerated(textPage, charIndex) === 1) {
        continue;
      }
      let text = objects.get(object);

      if (!text) {
        text = readObject(object);
        objects.set(object, text);

        if (hasActualText(pdfium, object)) {
          givenLetters.set(object, []);
        }
      }
      const letters = givenLetters.get(object);

      if (letters) {
        letters.push(charIndex);
        continue;
      }
      if (object !== last) {
        inverse = invert(text.matrix);
        last = object;
      }
      pdfium.FPDFText_GetCharOrigin(textPage, charIndex, origin, origin + 8);
      const [x, y] = pdfium.readDoubles(origin, 2);
      const position = transformPoint(inverse as Matrix, { x, y });
      const index = findGlyph(text, position, nextIndexes.get(object) ?? 0);

      if (index !== undefined) {
        nextIndexes.set(object, index + 1);
        addLetter(charIndex, object, index);
      }
    }
  });
  givenLetters.forEach((charIndexes, object) => {
    const { length } = objects.get(object)!.codes;

    if (length === 1 || length === charIndexes.length) {
      charIndexes.forEach((charIndex, index) =>
        addLetter(charIndex, object, length === 1 ? 0 : index),
      );
    }
  });
  const lines = readTextLines(pdfium, page);

  return {
    glyphs: new Map(
      lines.map((line) => [
        line,
        line.letters.map(({ charIndex }) => places.get(charIndex)),
      ]),
    ),
    lines,
    objects,
  };
}

function findGlyph(
  { positions, size }: TextObject,
  { x, y }: { x: number; y: number },
  nextIndex: number,
): number | undefined {
  const tolerance = Math.abs(size) * TOLERANCE;
  const isThere = (index: number) =>
    Math.abs(positions[index] - x) <= tolerance;

  if (Math.abs(y) > tolerance) {
    return undefined;
  }
  // Letters drawn as one, such as fi, are all at its place
  if (nextIndex > 0 && isThere(nextIndex - 1) && !isThere(nextIndex)) {
    return nextIndex - 1;
  }
  for (let index = nextIndex; index < positions.length; index++) {
    if (isThere(index)) {
      return index;
    }
  }
  // The letters written from right to left are read in the other order
  const index = positions.findIndex((_, start) => isThere(start));
  return index === -1 ? undefined : index;
}
