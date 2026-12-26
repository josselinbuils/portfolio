import { spend } from './budget';
import { UnsupportedError } from './UnsupportedError';
import { FormulaError, type Matrix, type Scalar } from './values';

const MATRIX_SIZE_MAX = 4_000_000;

/** Applies a function to each cell of some arrays, where a single row, column or value is repeated. */
export function broadcast(
  values: readonly (Matrix | Scalar)[],
  run: (...scalars: Scalar[]) => Scalar,
): Matrix {
  const matrices = values.filter((value) => Array.isArray(value));
  const rowCount = Math.max(...matrices.map((matrix) => matrix.length));
  const columnCount = Math.max(...matrices.map((matrix) => matrix[0].length));

  checkMatrixSize(rowCount, columnCount);

  return Array.from({ length: rowCount }, (_, row) => {
    spend(columnCount);

    return Array.from({ length: columnCount }, (__, column) =>
      runSafely(() =>
        run(...values.map((value) => getScalar(value, row, column))),
      ),
    );
  });
}

/** @throws when an array would take too much memory. */
export function checkMatrixSize(rowCount: number, columnCount: number): void {
  if (rowCount * columnCount > MATRIX_SIZE_MAX) {
    throw UnsupportedError.instance;
  }
}

/** Gives the error of a function as a value. */
export function runSafely<T>(run: () => T): FormulaError['value'] | T {
  try {
    return run();
  } catch (error) {
    if (error instanceof FormulaError) {
      return error.value;
    }
    throw error;
  }
}

function getScalar(
  value: Matrix | Scalar,
  row: number,
  column: number,
): Scalar {
  if (!Array.isArray(value)) {
    return value;
  }
  const values = value[value.length === 1 ? 0 : row] as Scalar[] | undefined;
  const index = values?.length === 1 ? 0 : column;

  return values && index < values.length ? values[index] : { error: '#N/A' };
}
