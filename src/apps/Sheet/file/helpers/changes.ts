import { COLUMNS_MAX, ROWS_MAX } from '../../formulas/addresses';
import {
  type ObjectEdge,
  type ObjectSpan,
  type Range,
  type Sheet,
  type SheetObject,
  type StructureChange,
} from '../../types/Workbook';

/** Index of a row or column of the file once the sheet changed, undefined if it was removed. */
export function getNewIndex(
  index: number,
  axis: StructureChange['axis'],
  changes: readonly StructureChange[],
): number | undefined {
  let newIndex = index;

  for (const change of changes) {
    if (change.axis !== axis || newIndex < change.index) {
      continue;
    }
    if (change.type === 'insert') {
      newIndex += change.count;
    } else if (newIndex < change.index + change.count) {
      return undefined;
    } else {
      newIndex -= change.count;
    }
  }
  return newIndex;
}

/** Where an object is on an axis of the sheet as it is now. */
export function getObjectSpan(
  { changes = [] }: Pick<Sheet, 'changes'>,
  object: SheetObject,
  axis: StructureChange['axis'],
): ObjectSpan {
  return moveSpan(
    object[`${axis}s`],
    axis,
    object.behavior,
    changes.slice(object.changeCount),
  );
}

/** Index in the file of a row or column, undefined if it was added. */
export function getOldIndex(
  index: number,
  axis: StructureChange['axis'],
  changes: readonly StructureChange[],
): number | undefined {
  let oldIndex = index;

  for (const change of changes.toReversed()) {
    if (change.axis !== axis || oldIndex < change.index) {
      continue;
    }
    if (change.type === 'delete') {
      oldIndex += change.count;
    } else if (oldIndex < change.index + change.count) {
      return undefined;
    } else {
      oldIndex -= change.count;
    }
  }
  return oldIndex;
}

/** The part of a range that is left, if any. */
export function moveRange(
  range: Range,
  changes: readonly StructureChange[],
): Range | undefined {
  let moved = range;

  for (const { axis, count, index, type } of changes) {
    const [first, last] =
      axis === 'row' ? [moved.top, moved.bottom] : [moved.left, moved.right];
    const max = (axis === 'row' ? ROWS_MAX : COLUMNS_MAX) - 1;

    if (first === 0 && last === max) {
      // A whole row or column stays whole.
      continue;
    }
    const newFirst =
      type === 'insert'
        ? first + (first >= index ? count : 0)
        : first < index
          ? first
          : Math.max(index, first - count);
    const newLast =
      type === 'insert'
        ? Math.min(max, last + (last >= index ? count : 0))
        : last < index
          ? last
          : Math.max(index - 1, last - count);

    if (newFirst > newLast) {
      return undefined;
    }
    moved =
      axis === 'row'
        ? { ...moved, bottom: newLast, top: newFirst }
        : { ...moved, left: newFirst, right: newLast };
  }
  return moved;
}

/** Where an object of the file goes on an axis, from the next row or column if its own was removed. */
export function moveSpan(
  span: ObjectSpan,
  axis: StructureChange['axis'],
  behavior: SheetObject['behavior'],
  changes: readonly StructureChange[],
): ObjectSpan {
  const { end, start } = span;

  if (behavior === 'absolute') {
    return span;
  }
  const newStart = moveEdge(start, axis, changes);

  return {
    end:
      behavior === 'oneCell'
        ? { ...end, index: end.index + newStart.index - start.index }
        : moveEdge(end, axis, changes),
    start: newStart,
  };
}

function moveEdge(
  edge: ObjectEdge,
  axis: StructureChange['axis'],
  changes: readonly StructureChange[],
): ObjectEdge {
  let next = edge.index;
  let index = getNewIndex(next, axis, changes);

  while (index === undefined) {
    index = getNewIndex(++next, axis, changes);
  }
  return { index, offset: next === edge.index ? edge.offset : 0 };
}
