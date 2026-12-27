import { type Point } from '../../../types/Geometry';
import { type TextLine } from '../../../types/Text';
import { type Matrix, multiply, transformPoint } from '../../core/geometry';
import { type FontHandle, type PageObjectHandle } from '../../core/handles';
import { type PageContent } from '../content/PageContent';
import { type PageText, type TextObject } from '../content/readPageText';
import { type SeparatedLines, type TextPart } from '../content/separateLines';
import { type DocumentFonts } from '../fonts/DocumentFonts';
import { getMedian } from './helpers/getMedian';

export type Glyph = {
  code: number;
  /** In the object of the look. */
  index: number;
  look: Look;
  /** Along the line, in the space of the text. */
  position: number;
};

/** An object of the line, that gives their look to its letters. */
export type Look = {
  /** Of a font of the app in the space of the text, as some fonts of the files have another unit or are upside down. */
  fallbackScale: { x: number; y: number };
  font: FontHandle;
  glyphCount: number;
  /** To the space of the page. */
  matrix: Matrix;
  object: PageObjectHandle;
  /** Points along the line for 1 in the space of the text. */
  scale: number;
  size: number;
  /** What is usually added between two letters, along the line. */
  spacing: number;
  /** Place on the line of the position 0 of the text. */
  start: number;
};

/** What a line is made of: a glyph with its letters, or a space that is only a gap. */
export type Unit = {
  /** Several when some of them have no letter. */
  glyphs: Glyph[];
  letters: string[];
  start: number;
  /** The one of the font, that the line can change. */
  width: number;
};

/** Compared to its size, the usual height of a font and the one from which it has another unit. */
const FONT_HEIGHT = 1.2;
const MAX_FONT_HEIGHT = 4;

type Part = {
  look: Look;
  part: TextPart;
  text: TextObject;
};

export function isSpace({ letters }: Pick<Unit, 'letters'>): boolean {
  return letters.length > 0 && letters.join('').trim() === '';
}

/** The glyphs of a line, whose objects draw nothing else. */
export function readLine(
  content: PageContent,
  text: PageText,
  { parts }: SeparatedLines,
  fonts: DocumentFonts,
  line: TextLine,
): Unit[] {
  const lineParts = (parts.get(line) ?? []).map((part) =>
    readPart(content, text, fonts, line, part),
  );
  const units = readUnits(text, fonts, line, lineParts);

  lineParts.forEach(({ look }) => {
    addSilentGlyphs(units, lineParts, look);
    look.spacing = getSpacing(units, look);
  });
  return units;
}

/** Puts the glyphs that draw no known letter with the one they follow, to move with it. */
function addSilentGlyphs(units: Unit[], parts: Part[], look: Look): void {
  const { part, text } = parts.find((other) => other.look === look)!;
  const owners = new Map(
    units.flatMap((unit) =>
      unit.glyphs
        .filter((glyph) => glyph.look === look)
        .map(({ index }) => [index, unit]),
    ),
  );
  let owner = owners.get(Math.min(...owners.keys()));

  for (let index = 0; index < look.glyphCount; index++) {
    if (owners.has(index)) {
      owner = owners.get(index);
    } else {
      owner?.glyphs.push(createGlyph(text, part, look, index));
    }
  }
}

function createGlyph(
  { codes, positions }: TextObject,
  { firstIndex }: TextPart,
  look: Look,
  index: number,
): Glyph {
  return {
    code: codes[firstIndex + index],
    index,
    look,
    position: positions[firstIndex + index] - positions[firstIndex],
  };
}

function getFallbackScale(
  [a, b, c, d]: Matrix,
  size: number,
  lineHeight: number,
  hasOutlines: boolean,
): Look['fallbackScale'] {
  const height = lineHeight / (Math.hypot(c, d) * size);
  const scale = height > MAX_FONT_HEIGHT ? height / FONT_HEIGHT : 1;
  const isUpsideDown = !hasOutlines && a * d - b * c > 0;

  return { x: scale, y: isUpsideDown ? -scale : scale };
}

/** Place of a point along a line. */
function getPlace({ angle, x, y }: TextLine, point: Point): number {
  const radians = (angle * Math.PI) / 180;

  return (point.x - x) * Math.cos(radians) + (point.y - y) * Math.sin(radians);
}

function getSpacing(units: Unit[], look: Look): number {
  return (
    getMedian(
      units.flatMap((unit, index) => {
        const next = units.at(index + 1);

        return next &&
          !isSpace(unit) &&
          !isSpace(next) &&
          unit.glyphs.at(0)?.look === look &&
          next.glyphs.at(0)?.look === look
          ? [next.start - unit.start - unit.width]
          : [];
      }),
    ) ?? 0
  );
}

function readPart(
  { page, pdfium }: PageContent,
  { objects }: PageText,
  fonts: DocumentFonts,
  line: TextLine,
  part: TextPart,
): Part {
  const text = objects.get(part.source)!;
  // The object of the part starts at the position 0
  const matrix = multiply(
    [1, 0, 0, 1, text.positions[part.firstIndex], 0],
    text.matrix,
  );
  const shownMatrix = multiply(matrix, page.matrix);
  const start = getPlace(line, transformPoint(shownMatrix, { x: 0, y: 0 }));
  const font = pdfium.FPDFTextObj_GetFont(part.object);

  return {
    look: {
      fallbackScale: getFallbackScale(
        shownMatrix,
        text.size,
        line.height,
        fonts.hasOutlines(font),
      ),
      font,
      glyphCount: part.count,
      matrix,
      object: part.object,
      scale:
        getPlace(line, transformPoint(shownMatrix, { x: 1, y: 0 })) - start,
      size: text.size,
      spacing: 0,
      start,
    },
    part,
    text,
  };
}

function readUnits(
  { glyphs }: PageText,
  fonts: DocumentFonts,
  line: TextLine,
  parts: Part[],
): Unit[] {
  const places = glyphs.get(line) ?? [];
  const units: Unit[] = [];

  line.letters.forEach(({ end, start, text: letter }, letterIndex) => {
    const place = places[letterIndex];
    const found = parts.findLast(
      ({ part }) =>
        part.source === place?.object && part.firstIndex <= place.index,
    );

    if (!place || !found) {
      units.push({ glyphs: [], letters: [letter], start, width: end - start });
      return;
    }
    const { look, part, text } = found;
    const index = place.index - part.firstIndex;
    const lastUnit = units.at(-1);

    if (
      lastUnit?.glyphs[0]?.look === look &&
      lastUnit.glyphs[0].index === index
    ) {
      lastUnit.letters.push(letter);
      return;
    }
    const glyph = createGlyph(text, part, look, index);

    units.push({
      glyphs: [glyph],
      letters: [letter],
      start: look.start + glyph.position * look.scale,
      width: fonts.getWidth(look.font, glyph.code) * look.size * look.scale,
    });
  });
  return units;
}
