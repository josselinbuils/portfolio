import { type Cell, type Range, type Sheet } from '../../types/Workbook';
import { COLUMNS_MAX, ROWS_MAX } from '../addresses';
import { spend } from './budget';
import { CellMap } from './CellMap';
import { ColumnIndex } from './ColumnIndex';
import { type FormulaNode, type RangeNode } from './FormulaNode';
import { PendingError } from './PendingError';
import { fail, isError, type Scalar } from './values';

/** What the formula being calculated has read. */
export type ReadTracker = { hasReadOutdated: boolean };

type CacheEntry<T> = { hasReadOutdated: boolean; value: T };

/** Values of a sheet, with the formulas that fill or read its cells. */
export class SheetValues {
  /** Formulas that fill the cells around their own one, by cell. */
  readonly fillers = new CellMap<FormulaNode>();
  /** Formulas that read a cell, by cell. */
  readonly listeners = new CellMap<FormulaNode[]>();
  readonly nodes = new CellMap<FormulaNode>();
  sheet: Sheet;
  private readonly indexes = new Map<string, CacheEntry<ColumnIndex>>();
  /** Shared by the formulas that read the same range. */
  private readonly rangeNodes = new Map<string, RangeNode>();
  /** The ranges are cut into blocks of rows whose sizes are powers of two, to find fast the ones of a cell. */
  private readonly rowBlocks = new Map<number, RangeNode[]>();
  private readonly sortedNumbers = new Map<string, CacheEntry<Float64Array>>();
  private readonly tracker: ReadTracker;
  private usedColumnCount?: number;
  private usedRows?: number[];

  constructor(sheet: Sheet, tracker: ReadTracker) {
    this.sheet = sheet;
    this.tracker = tracker;
  }

  /** Has to be called before the values change. */
  clearCaches(): void {
    this.indexes.clear();
    this.sortedNumbers.clear();
    this.usedColumnCount = undefined;
    this.usedRows = undefined;
  }

  /** Whole rows and columns are cut after the last used cell. */
  clip(range: Range, rowCount = this.getUsedRowCount()): Range {
    return {
      ...range,
      bottom:
        range.bottom === ROWS_MAX - 1
          ? Math.max(Math.min(range.bottom, rowCount - 1), range.top)
          : range.bottom,
      right:
        range.right === COLUMNS_MAX - 1
          ? Math.max(
              Math.min(range.right, this.getUsedColumnCount() - 1),
              range.left,
            )
          : range.right,
    };
  }

  /** Calls back for the cells of a range that are not empty, row by row. */
  forEach(
    range: Range,
    callback: (value: Scalar, row: number, column: number) => void,
  ): void {
    const rows = this.getUsedRows();
    const lastColumn = Math.min(range.right, this.getUsedColumnCount() - 1);

    for (let index = findFirst(rows, range.top); index < rows.length; index++) {
      const row = rows[index];

      if (row > range.bottom) {
        return;
      }
      for (let column = range.left; column <= lastColumn; column++) {
        const value = this.read(row, column, range);

        if (value !== undefined) {
          callback(value, row, column);
        }
      }
    }
  }

  /** Calls back for the formulas and the ranges that read a cell. */
  forEachListener(
    row: number,
    column: number,
    callback: (listener: FormulaNode | RangeNode) => void,
  ): void {
    this.listeners.get(row, column)?.forEach((node) => {
      if (!node.isRemoved) {
        callback(node);
      }
    });

    if (this.rowBlocks.size === 0) {
      return;
    }
    for (let level = 0; ROWS_MAX >> level > 0; level++) {
      this.rowBlocks.get(getBlockKey(level, row >> level))?.forEach((node) => {
        if (column >= node.range.left && column <= node.range.right) {
          callback(node);
        }
      });
    }
  }

  getCell(row: number, column: number): Cell | undefined {
    return this.sheet.rows.get(row)?.cells.get(column);
  }

  /** To find values fast in a part of a column. */
  getIndex({ bottom, left, top }: Range): ColumnIndex {
    return this.cache(this.indexes, `${left} ${top} ${bottom}`, () => {
      const index = new ColumnIndex();
      this.forEach({ bottom, left, right: left, top }, (value, row) =>
        index.add(value, row - top),
      );

      return index;
    });
  }

  /** Formula in a cell, or the one that fills it. */
  getNode(row: number, column: number): FormulaNode | undefined {
    return this.nodes.get(row, column) ?? this.fillers.get(row, column);
  }

  /** @throws the first error of the range. */
  getSortedNumbers(range: Range): Float64Array {
    const { bottom, left, right, top } = range;

    return this.cache(
      this.sortedNumbers,
      `${left} ${top} ${right} ${bottom}`,
      () => {
        const numbers: number[] = [];
        this.forEach(range, (value) => {
          if (typeof value === 'number') {
            numbers.push(value);
          } else if (isError(value)) {
            fail(value.error);
          }
        });

        return new Float64Array(numbers).sort();
      },
    );
  }

  getUsedColumnCount(): number {
    if (this.usedColumnCount === undefined) {
      let count = 0;

      for (const { cells } of this.sheet.rows.values()) {
        for (const column of cells.keys()) {
          count = Math.max(count, column + 1);
        }
      }
      for (const column of this.fillers.columns.keys()) {
        count = Math.max(count, column + 1);
      }
      this.usedColumnCount = count;
    }
    return this.usedColumnCount;
  }

  getUsedRowCount(): number {
    return (this.getUsedRows().at(-1) ?? -1) + 1;
  }

  /** The formula will be found by the changes of these cells. */
  listen(node: FormulaNode, range: Range): void {
    const { bottom, left, right, top } = range;

    if (top === bottom && left === right) {
      const nodes = this.listeners.get(top, left);

      if (nodes) {
        nodes.push(node);
      } else {
        this.listeners.set(top, left, [node]);
      }
      return;
    }
    const key = `${left} ${top} ${right} ${bottom}`;
    let rangeNode = this.rangeNodes.get(key);

    if (!rangeNode) {
      rangeNode = {
        hasNewInput: false,
        isPending: false,
        listeners: [],
        range,
        waitingCount: 0,
      };
      this.rangeNodes.set(key, rangeNode);

      for (
        let end = bottom + 1, level = 0, start = top;
        start < end;
        level++, start >>= 1, end >>= 1
      ) {
        if (start & 1) {
          this.addToBlock(level, start++, rangeNode);
        }
        if (end & 1) {
          this.addToBlock(level, --end, rangeNode);
        }
      }
    }
    rangeNode.listeners.push(node);
  }

  /**
   * Value of a cell for the formula being calculated.
   * @throws a PendingError if the cell has to be calculated first, with all the ones of the range being read.
   */
  read(row: number, column: number, range?: Range): Scalar {
    const cell = this.getCell(row, column);
    spend(1);
    const node =
      cell?.formula === undefined
        ? this.fillers.get(row, column)
        : this.nodes.get(row, column);

    if (!node) {
      return cell?.value;
    }
    if (node.isPending) {
      throw PendingError.get(range ? this.getPendingNodes(range) : [node]);
    }
    if (node.isOutdated) {
      this.tracker.hasReadOutdated = true;
    }
    return node.getValueAt(row, column);
  }

  /** Forgets the formulas that were removed or replaced. */
  removeOldListeners(): void {
    const nodes = [...this.listeners.columns.values()].flatMap((rows) => [
      ...rows.values(),
    ]);
    const rangeNodes = [...this.rangeNodes.values()];

    for (const listeners of [
      ...nodes,
      ...rangeNodes.map((node) => node.listeners),
    ]) {
      const keptNodes = listeners.filter(({ isRemoved }) => !isRemoved);

      if (keptNodes.length < listeners.length) {
        listeners.length = 0;
        keptNodes.forEach((node) => listeners.push(node));
      }
    }
    for (const [key, { listeners }] of this.rangeNodes) {
      if (listeners.length === 0) {
        this.rangeNodes.delete(key);
      }
    }
    for (const [key, blockNodes] of this.rowBlocks) {
      this.rowBlocks.set(
        key,
        blockNodes.filter(({ listeners }) => listeners.length > 0),
      );
    }
  }

  private addToBlock(level: number, index: number, node: RangeNode): void {
    const key = getBlockKey(level, index);
    const nodes = this.rowBlocks.get(key);

    if (nodes) {
      nodes.push(node);
    } else {
      this.rowBlocks.set(key, [node]);
    }
  }

  private cache<T>(
    entries: Map<string, CacheEntry<T>>,
    key: string,
    create: () => T,
  ): T {
    const { tracker } = this;
    let entry = entries.get(key);

    if (!entry) {
      const { hasReadOutdated } = tracker;
      tracker.hasReadOutdated = false;
      const value = create();
      entry = { hasReadOutdated: tracker.hasReadOutdated, value };
      entries.set(key, entry);
      tracker.hasReadOutdated = hasReadOutdated;
    }
    tracker.hasReadOutdated ||= entry.hasReadOutdated;

    return entry.value;
  }

  private getPendingNodes({ bottom, left, right, top }: Range): FormulaNode[] {
    const pendingNodes = new Set<FormulaNode>();

    for (const { columns } of [this.nodes, this.fillers]) {
      for (const [column, nodes] of columns) {
        if (column >= left && column <= right) {
          for (const [row, node] of nodes) {
            if (node.isPending && row >= top && row <= bottom) {
              pendingNodes.add(node);
            }
          }
        }
      }
    }
    return [...pendingNodes];
  }

  private getUsedRows(): number[] {
    if (!this.usedRows) {
      const rows = new Set(this.sheet.rows.keys());

      for (const fillers of this.fillers.columns.values()) {
        for (const row of fillers.keys()) {
          rows.add(row);
        }
      }
      this.usedRows = [...rows].sort((row, otherRow) => row - otherRow);
    }
    return this.usedRows;
  }
}

/** Index of the first item that is not lower than a value. */
function findFirst(items: readonly number[], value: number): number {
  let low = 0;
  let high = items.length;

  while (low < high) {
    const middle = (low + high) >> 1;

    if (items[middle] < value) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

function getBlockKey(level: number, index: number): number {
  return level * ROWS_MAX * 2 + index;
}
