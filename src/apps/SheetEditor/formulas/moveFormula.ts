import { mapCorners } from './helpers/corners';
import { replaceTokens } from './helpers/replaceTokens';

/** The formula once pasted some columns and rows further, where only the references without $ move. */
export function moveFormula(
  formula: string,
  { columns, rows }: { columns: number; rows: number },
): string {
  return replaceTokens(formula, ({ text, type }) =>
    type === 'reference'
      ? mapCorners(text, (corners) =>
          corners.map((corner) => ({
            ...corner,
            column: move(corner.column, corner.isColumnFixed, columns),
            row: move(corner.row, corner.isRowFixed, rows),
          })),
        )
      : undefined,
  );
}

function move(
  index: number | undefined,
  isFixed: boolean,
  count: number,
): number | undefined {
  return index === undefined || isFixed ? index : index + count;
}
