import { type ColorReader } from '../file/helpers/colors';
import { type Border } from '../types/CellStyle';
import { type TableStyle } from '../types/TableStyle';

/** The one that Excel gives to a new table. */
export const DEFAULT_PIVOT_STYLE = 'PivotStyleLight16';

/** Indexes of the colors in the theme. */
const WHITE = 0;
const BLACK = 1;
const FIRST_ACCENT = 4;
/** Each one exists without color, then in the six accents of the theme. */
const FAMILY_SIZE = 7;
const NAME = /^PivotStyle(Light|Medium|Dark)(\d+)$/;

/** The files only name these styles. The ones of a color look like the most used of them. */
export function createPivotStyle(
  name: string,
  readColor: ColorReader,
): TableStyle | undefined {
  const match = NAME.exec(name);

  if (!match) {
    return undefined;
  }
  const [, kind, digits] = match;
  const accent = (Number(digits) - 1) % FAMILY_SIZE;
  const getColor = (theme: number, tint = 0): string =>
    readColor({
      attributes: new Map([
        ['theme', String(theme)],
        ['tint', String(tint)],
      ]),
    }) ?? '#000000';

  const [main, middle, light] =
    accent === 0
      ? [getColor(BLACK), getColor(WHITE, -0.35), getColor(WHITE, -0.15)]
      : [0, 0.4, 0.8].map((tint) => getColor(FIRST_ACCENT + accent - 1, tint));
  const line: Border = { color: middle, kind: 'solid', width: 1 };

  return {
    headerRow:
      kind === 'Light'
        ? { borderBottom: line, fill: light, isBold: true }
        : { color: getColor(WHITE), fill: main, isBold: true },
    totalRow: { borderTop: line, fill: light, isBold: true },
  };
}
