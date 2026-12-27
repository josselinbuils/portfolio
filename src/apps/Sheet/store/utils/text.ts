import { type CellStyle } from '../../types/CellStyle';

type FontStyle = Pick<
  CellStyle,
  'fontFamily' | 'fontSize' | 'isBold' | 'isItalic'
>;

/** On each side of the text of a cell. */
export const CELL_PADDING = 3;
/** Its letters are one under the other. */
export const STACKED_ROTATION = 255;

const INDENT_WIDTH = 9;
const PIXELS_PER_POINT = 4 / 3;

/** Their usual replacement is wider, so numbers would no longer fit. */
const NARROW_FONTS = /^(aptos|calibri|carlito)/i;

const fonts = new WeakMap<FontStyle, string>();
let context: CanvasRenderingContext2D | null | undefined;

/** Clockwise, in radians. */
export function getAngle(rotation: number): number {
  return ((rotation <= 90 ? -rotation : rotation - 90) * Math.PI) / 180;
}

export function getFont(style: FontStyle): string {
  let font = fonts.get(style);

  if (font === undefined) {
    font = [
      style.isItalic && 'italic',
      style.isBold && 'bold',
      `${getFontSize(style)}px`,
      getFontFamily(style),
    ]
      .filter(Boolean)
      .join(' ');
    fonts.set(style, font);
  }
  return font;
}

export function getFontFamily({
  fontFamily,
}: Pick<FontStyle, 'fontFamily'>): string {
  const name = `"${fontFamily.replaceAll(/["\\]/g, '')}"`;

  return NARROW_FONTS.test(fontFamily)
    ? `${name}, Carlito, "Sheet Narrow", Arial, sans-serif`
    : `${name}, Arial, sans-serif`;
}

/** In pixels. */
export function getFontSize({ fontSize }: FontStyle): number {
  return fontSize * PIXELS_PER_POINT;
}

export function getIndentWidth({ indent = 0 }: CellStyle): number {
  return indent * INDENT_WIDTH;
}

export function getLineHeight(style: FontStyle): number {
  return Math.round(getFontSize(style) * 1.3);
}

export function getTextWidth(text: string, font: string): number {
  context ??= document.createElement('canvas').getContext('2d');

  if (!context) {
    return 0;
  }
  context.font = font;

  return context.measureText(text).width;
}

/** Room that a text takes once it is turned. */
export function getTurnedSize(
  { rotation = 0 }: CellStyle,
  width: number,
  height: number,
): { height: number; width: number } {
  const angle = getAngle(rotation);
  const [cosine, sine] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];

  return {
    height: width * sine + height * cosine,
    width: width * cosine + height * sine,
  };
}

/** Cuts a text into lines no wider than a width, between its words if possible. */
export function wrapText(
  text: string,
  width: number,
  measure: (text: string) => number,
): string[] {
  return text.split(/\r?\n/).flatMap((paragraph) => {
    const lines: string[] = [];
    let line = '';

    for (const word of paragraph.split(/(?<=[\s-])/)) {
      if (measure((line + word).trimEnd()) <= width) {
        line += word;
        continue;
      }
      if (line) {
        lines.push(line.trimEnd());
        line = '';
      }
      for (const character of word) {
        if (line && measure(line + character) > width) {
          lines.push(line);
          line = '';
        }
        line += character;
      }
    }
    return [...lines, line.trimEnd()];
  });
}
