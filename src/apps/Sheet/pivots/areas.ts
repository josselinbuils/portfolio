import { isInRange } from '../store/utils/ranges';
import { type PivotDefinition, type PivotTable } from '../types/PivotTable';
import { type Position, type Range, type Workbook } from '../types/Workbook';

/** Whose content the app calculates. */
export type KnownPivot = PivotTable & { definition: PivotDefinition };

/** Pivot table that a cell belongs to, or whose filters it belongs to. */
export function findPivot(
  { pivots = [] }: Workbook,
  sheetId: string,
  position: Position,
): PivotTable | undefined {
  return pivots.find(
    (pivot) =>
      pivot.sheetId === sheetId &&
      getPivotRanges(pivot).some((range) => isInRange(range, position)),
  );
}

/** With the empty row under them. */
export function getFilterHeight(filterCount: number): number {
  return filterCount > 0 ? filterCount + 1 : 0;
}

/** Cells of a pivot table, then the ones of its filters. */
export function getPivotRanges({
  filterCount,
  range,
}: Pick<PivotTable, 'filterCount' | 'range'>): Range[] {
  const { left, top } = range;

  return [
    range,
    ...(filterCount > 0
      ? [
          {
            bottom: top - 2,
            left,
            right: left + 1,
            top: top - getFilterHeight(filterCount),
          },
        ]
      : []),
  ];
}

export function isKnownPivot(pivot: PivotTable): pivot is KnownPivot {
  return pivot.definition !== undefined;
}

/** Whether it is the same table before and after a change. */
export function isSamePivot(
  { name, sheetId }: PivotTable,
  other: PivotTable,
): boolean {
  return name === other.name && sheetId === other.sheetId;
}
