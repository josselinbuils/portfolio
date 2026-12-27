import { type Cell, type Range } from '../../types/Workbook';
import { type Expression } from '../parseFormula';
import { type SheetValues } from './SheetValues';
import { type Matrix, type Scalar } from './values';

/** Range read by some formulas. */
export type RangeNode = Listener & {
  readonly listeners: FormulaNode[];
  readonly range: Range;
};

/** What has to be calculated again when something that it reads changes. */
type Listener = {
  hasNewInput: boolean;
  isPending: boolean;
  /** Number of changes that it still has to wait for. */
  waitingCount: number;
};

/** Cell that has a formula. */
export class FormulaNode implements Listener {
  hasChanged = false;
  hasNewInput = false;
  /** Whether the result can fill any number of cells. */
  isDynamic = false;
  isEvaluating = false;
  /** Whether a function is not supported, here or in the cells that it reads. */
  isOutdated = false;
  isPending = false;
  isRemoved = false;
  /** Whether a range gives all its values only because of the kind of the formula, which the files have to tell. */
  isSpread = false;
  isSubtotal = false;
  isVolatile = false;
  /** Names, tables and sheets that the formula mentions, in lowercase. */
  names: string[] = [];
  /** Cells that the formula fills, at least its own one. */
  range: Range;
  /** Missing if the formula makes no sense. */
  tree?: Expression;
  /** Of its own cell, the one of the file until it is calculated. */
  value: Scalar;
  /** Cells whose listeners were told to wait for this one. */
  waitedRange: Range;
  waitingCount = 0;
  /** Missing if it has not been calculated or if it is a single value. */
  private matrix?: Matrix;

  constructor(
    readonly cell: Cell,
    readonly sheet: SheetValues,
    readonly row: number,
    readonly column: number,
  ) {
    this.range = cell.arrayRange ?? {
      bottom: row,
      left: column,
      right: column,
      top: row,
    };
    this.value = cell.value;
    this.waitedRange = this.range;
  }

  /** Value of one of the cells that the formula fills. */
  getValueAt(row: number, column: number): Scalar {
    if (row === this.row && column === this.column) {
      return this.value;
    }
    if (!this.matrix) {
      return this.sheet.getCell(row, column)?.value;
    }
    const { length } = this.matrix;
    const y = row - this.row;
    const x = column - this.column;

    if (this.isDynamic) {
      return y < length ? this.matrix[y].at(x) : undefined;
    }
    const values = this.matrix[length === 1 ? 0 : y] as Scalar[] | undefined;

    return values?.length === 1
      ? values[0]
      : (values?.at(x) ?? { error: '#N/A' });
  }

  setResult(result: Matrix | Scalar): void {
    if (Array.isArray(result)) {
      this.matrix = result;
      this.value = result[0][0];
    } else {
      this.matrix = this.cell.arrayRange && [[result]];
      this.value = result;
    }
  }
}
