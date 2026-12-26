import { isError, isPlainNumber, type Scalar } from './values';

const NO_ROWS: readonly number[] = [];

/** Rows of a part of a column by value. */
export class ColumnIndex {
  /** Texts that look like a number, which only the criteria take for numbers. */
  private readonly numericTexts = new Map<number, number[]>();
  private readonly rows = new Map<boolean | number | string, number[]>();

  add(value: Scalar, row: number): void {
    if (value === undefined || isError(value)) {
      return;
    }
    addTo(this.rows, getKey(value), row);

    if (typeof value === 'string' && isPlainNumber(value)) {
      addTo(this.numericTexts, Number(value), row);
    }
  }

  /** From the first one to the last one. */
  getRows(value: boolean | number | string): readonly number[] {
    return this.rows.get(getKey(value)) ?? NO_ROWS;
  }

  getRowsOfNumericTexts(value: number): readonly number[] {
    return this.numericTexts.get(value) ?? NO_ROWS;
  }
}

function addTo<K>(rows: Map<K, number[]>, key: K, row: number) {
  const values = rows.get(key);

  if (values) {
    values.push(row);
  } else {
    rows.set(key, [row]);
  }
}

/** The case of the texts and the digits after the 15th one do not count. */
function getKey(value: boolean | number | string): boolean | number | string {
  if (typeof value === 'string') {
    return value.toLowerCase();
  }
  return typeof value === 'number' && !Number.isInteger(value)
    ? Number(value.toPrecision(15))
    : value;
}
