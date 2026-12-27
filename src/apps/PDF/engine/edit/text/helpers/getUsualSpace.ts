import { isSpace, type Unit } from '../readLine';
import { getMedian } from './getMedian';

/** Under, the spaces of a line do not tell the usual one. */
const MIN_COUNT = 3;

/**
 * The space of a justified text before its lines are widened: the one of its
 * last line, otherwise the one of its font.
 */
export function getUsualSpace(
  rows: Unit[][],
  fontSpace: number | undefined,
): number | undefined {
  const spaces = rows.map((units) =>
    units.flatMap((unit, index) => {
      const next = units.at(index + 1);
      return isSpace(unit) && next ? [next.start - unit.start] : [];
    }),
  );
  const medians = spaces.flatMap((items) => getMedian(items) ?? []);
  const last = spaces.at(-1) ?? [];
  const smallest = Math.min(...medians);

  // The last line can be widened too, when the text goes on elsewhere
  return last.length >= MIN_COUNT && getMedian(last)! <= smallest * 1.3
    ? getMedian(last)
    : (fontSpace ?? (medians.length > 0 ? smallest : undefined));
}
