import { type Border, type CellStyle } from '../../types/CellStyle';
import { type TableStyle } from '../../types/TableStyle';
import { type ColorReader } from './colors';

/** Indexes of the colors in the theme. */
const WHITE = 0;
const BLACK = 1;
const FIRST_ACCENT = 4;

const BOLD = { isBold: true };
/** Each one exists without color, then in the six accents of the theme. */
const FAMILY_SIZE = 7;
const NAME = /^TableStyle(Light|Medium|Dark)(\d+)$/;

/** The files only name these styles, such as TableStyleMedium2. */
export function createBuiltInTableStyle(
  name: string,
  readColor: ColorReader,
): TableStyle | undefined {
  const [, kind, digits] = NAME.exec(name) ?? [];
  const index = Number(digits) - 1;
  const accent = index % FAMILY_SIZE;
  const isDarkPair = kind === 'Dark' && index >= FAMILY_SIZE;
  // The last dark ones have two accents each
  const theme = isDarkPair
    ? FIRST_ACCENT + accent * 2 - 2
    : FIRST_ACCENT + accent - 1;

  const getColor = (themeIndex: number, tint = 0): string =>
    readColor({
      attributes: new Map([
        ['theme', String(themeIndex)],
        ['tint', String(tint)],
      ]),
    }) ?? '#000000';
  const getLine = (color: string, width = 1): Border => ({
    color,
    kind: 'solid',
    width,
  });
  const main = accent === 0 ? getColor(BLACK) : getColor(theme);
  const light = accent === 0 ? getColor(WHITE, -0.15) : getColor(theme, 0.8);
  const middle = accent === 0 ? getColor(WHITE, -0.35) : getColor(theme, 0.6);
  const black = getColor(BLACK);
  const white = getColor(WHITE);
  const line = getLine(main);
  const softLine = getLine(
    accent === 0 ? getColor(BLACK, 0.35) : getColor(theme, 0.4),
  );
  const whiteLine = getLine(white);
  const filled = { ...BOLD, color: white, fill: main };
  const bold = { firstColumn: BOLD, lastColumn: BOLD };

  switch (`${kind}${Math.floor(index / FAMILY_SIZE)}`) {
    case 'Dark0':
      return {
        ...bold,
        firstRowStripe: {
          fill: accent === 0 ? getColor(BLACK, 0.25) : getColor(theme, -0.25),
        },
        headerRow: { ...BOLD, borderBottom: getLine(white, 2), fill: black },
        totalRow: { ...BOLD, borderTop: getLine(white, 2) },
        wholeTable: {
          color: white,
          fill: accent === 0 ? getColor(BLACK, 0.45) : main,
        },
      };
    case 'Dark1':
      return {
        ...bold,
        firstRowStripe: { fill: middle },
        headerRow: {
          color: white,
          fill: accent === 0 ? black : getColor(theme + 1),
        },
        totalRow: { ...BOLD, borderTop: line },
        wholeTable: { fill: light },
      };
    case 'Light0':
      return {
        ...bold,
        firstRowStripe: { fill: light },
        headerRow: { ...BOLD, borderBottom: line },
        totalRow: { ...BOLD, borderTop: line },
        wholeTable: {
          borderBottom: line,
          borderTop: line,
          ...(accent > 0 && { color: getColor(theme, -0.25) }),
        },
      };
    case 'Light1':
      return {
        ...bold,
        headerRow: filled,
        horizontal: line,
        totalRow: { ...BOLD, borderTop: getLine(main, 2) },
        wholeTable: getBox(line),
      };
    case 'Light2':
      return {
        ...bold,
        firstRowStripe: { fill: light },
        headerRow: { ...BOLD, borderBottom: getLine(main, 2) },
        horizontal: line,
        totalRow: { ...BOLD, borderTop: getLine(main, 2) },
        vertical: line,
        wholeTable: getBox(line),
      };
    case 'Medium0':
      return {
        ...bold,
        firstRowStripe: { fill: light },
        headerRow: filled,
        horizontal: softLine,
        totalRow: { ...BOLD, borderTop: getLine(main, 2) },
        wholeTable: getBox(softLine),
      };
    case 'Medium1':
      return {
        firstColumn: filled,
        firstRowStripe: { fill: middle },
        headerRow: { ...filled, borderBottom: getLine(white, 3) },
        horizontal: whiteLine,
        lastColumn: filled,
        totalRow: { ...filled, borderTop: getLine(white, 3) },
        vertical: whiteLine,
        wholeTable: { fill: light },
      };
    case 'Medium2':
      return {
        firstColumn: filled,
        firstRowStripe: { fill: getColor(WHITE, -0.15) },
        headerRow: { ...filled, borderBottom: getLine(black, 2) },
        lastColumn: filled,
        totalRow: { borderTop: getLine(black, 2) },
        wholeTable: {
          borderBottom: getLine(black, 2),
          borderTop: getLine(black, 2),
        },
      };
    case 'Medium3':
      return {
        ...bold,
        firstRowStripe: { fill: middle },
        headerRow: BOLD,
        horizontal: softLine,
        totalRow: { ...BOLD, borderTop: getLine(main, 2) },
        vertical: softLine,
        wholeTable: { ...getBox(softLine), fill: light },
      };
    default:
      return undefined;
  }
}

function getBox(line: Border): Partial<CellStyle> {
  return {
    borderBottom: line,
    borderLeft: line,
    borderRight: line,
    borderTop: line,
  };
}
