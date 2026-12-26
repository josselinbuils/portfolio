import {
  COLUMNS_MAX,
  getColumnName,
  quoteSheetName,
  ROWS_MAX,
} from '../addresses';
import { broadcast } from '../helpers/broadcast';
import { spend } from '../helpers/budget';
import { type Evaluator } from '../helpers/Evaluator';
import { UnsupportedError } from '../helpers/UnsupportedError';
import {
  compare,
  fail,
  getRank,
  isError,
  isMatrix,
  type Matrix,
  Reference,
  type Scalar,
  toBoolean,
  toNumber,
  type Value,
} from '../helpers/values';
import { type Expression, parseFormula } from '../parseFormula';
import {
  define,
  defineLazy,
  each,
  type FunctionDefinitions,
  getArea,
} from './define';
import {
  createSimpleVector,
  createVector,
  findExact,
  findSorted,
  getSize,
  type Vector,
} from './helpers/vector';

const DYNAMIC = { isDynamic: true };
const REFERENCE_TYPES: Expression['type'][] = ['name', 'range', 'table'];

export const LOOKUP_FUNCTIONS: FunctionDefinitions = {
  ADDRESS: define(
    'row, column, [type], [is_a1], [sheet]',
    'Address of a cell as a text',
    each(
      ['number', 'number', 'number?', 'boolean?', 'text?'],
      (rowNumber, columnNumber, typeNumber, isA1 = true, sheetName = '') => {
        // An empty argument is a missing one here
        const type = typeNumber || 1;
        const row = Math.trunc(rowNumber);
        const column = Math.trunc(columnNumber);

        if (row < 1 || row > ROWS_MAX || column < 1 || column > COLUMNS_MAX) {
          fail('#VALUE!');
        }
        const isColumnFixed = type % 2 === 1;
        const isRowFixed = type < 3;
        const address = isA1
          ? `${isColumnFixed ? '$' : ''}${getColumnName(column - 1)}${isRowFixed ? '$' : ''}${row}`
          : `R${isRowFixed ? row : `[${row}]`}C${isColumnFixed ? column : `[${column}]`}`;

        return sheetName ? `${quoteSheetName(sheetName)}!${address}` : address;
      },
    ),
  ),
  ANCHORARRAY: define(
    'cell',
    'Cells filled by the formula of a cell, like A1#',
    ([reference]) => {
      const { left, sheet, top } = getArea(reference);
      sheet.read(top, left);
      const node = sheet.nodes.get(top, left);

      return node ? new Reference({ ...node.range, sheet }) : fail('#REF!');
    },
  ),
  CHOOSE: defineLazy(
    'index, value, …',
    'One of the values, by its rank',
    ([index, ...expressions], evaluator) => {
      const operand = evaluator.evaluateOperand(index);
      const checkOffset = (value: Scalar) => {
        const offset = getOffset(value, evaluator);

        return offset < expressions.length ? offset : fail('#VALUE!');
      };

      return isMatrix(operand)
        ? broadcast(
            [
              operand,
              ...expressions.map((value) => evaluator.evaluateArray(value)),
            ],
            (value, ...items) => items[checkOffset(value)],
          )
        : evaluator.evaluate(expressions[checkOffset(operand)]);
    },
  ),
  COLUMN: define(
    '[reference]',
    'Number of the column of a cell',
    ([reference], evaluator) => {
      if (reference === undefined) {
        return evaluator.column + 1;
      }
      const area = getArea(reference);
      const { left, right } = area;

      return evaluator.isSpread(area)
        ? [
            Array.from(
              { length: right - left + 1 },
              (_, index) => left + index + 1,
            ),
          ]
        : left + 1;
    },
  ),
  COLUMNS: define('range', 'Number of columns of a range', ([value]) =>
    isError(value) ? value : getSize(value).columnCount,
  ),
  FILTER: define(
    'range, condition, [if_empty]',
    'Rows, or columns, that meet a condition',
    ([range, condition, ifEmpty], evaluator) => {
      const matrix = evaluator.toMatrix(range);
      const conditions = evaluator.toMatrix(condition);
      const isMet = (value: Scalar) => toBoolean(value);
      let result: Matrix;

      if (conditions[0].length === 1 && conditions.length === matrix.length) {
        result = matrix.filter((_, row) => isMet(conditions[row][0]));
      } else if (
        conditions.length === 1 &&
        conditions[0].length === matrix[0].length
      ) {
        const flags = conditions[0].map(isMet);
        result = flags.includes(true)
          ? matrix.map((row) => row.filter((_, column) => flags[column]))
          : [];
      } else {
        return fail('#VALUE!');
      }
      return result.length > 0 ? result : (ifEmpty ?? fail('#CALC!'));
    },
    DYNAMIC,
  ),
  HLOOKUP: define(
    'value, table, row, [is_sorted]',
    'Searches a value in the first row, then gives the one of another row',
    (values, evaluator) => lookUp(values, evaluator, false),
  ),
  HYPERLINK: define(
    'address, [text]',
    'Text of a link',
    ([address, text = address], evaluator) => evaluator.toOperand(text),
  ),
  INDEX: define(
    'range, row, [column], [area]',
    'Value at a row and a column of a range',
    ([range, row, column, areaNumber], evaluator) => {
      const areaIndex =
        areaNumber === undefined
          ? 0
          : getOffset(evaluator.toSingle(areaNumber), evaluator);
      const source =
        range instanceof Reference
          ? new Reference(range.areas.at(areaIndex) ?? fail('#REF!'))
          : range;

      if (isError(source)) {
        return source;
      }
      const rows = evaluator.toOperand(row);
      const columns = evaluator.toOperand(column);

      return isMatrix(rows) || isMatrix(columns)
        ? evaluator.lift([rows, columns], (rowNumber, columnNumber) => {
            const result = evaluator.toOperand(
              getPart(source, rowNumber, columnNumber, evaluator),
            );

            return isMatrix(result) ? result[0][0] : result;
          })
        : getPart(source, rows, columns, evaluator);
    },
    { arrayArguments: [0] },
  ),
  INDIRECT: define(
    'address, [is_a1]',
    'Cells whose address is a text',
    ([address, isA1 = true], evaluator) => {
      const text = evaluator.toSingle(address);

      if (!evaluator.toSingle(isA1)) {
        throw UnsupportedError.instance;
      }
      if (isError(text)) {
        return text;
      }
      return typeof text === 'string'
        ? evaluateAddress(text, evaluator)
        : fail('#REF!');
    },
    { isVolatile: true },
  ),
  LOOKUP: define(
    'value, range, [result_range]',
    'Searches the closest value under another one in a sorted range',
    ([value, range, resultRange], evaluator) => {
      const { columnCount, rowCount } = getSize(range);
      const isColumn = rowCount >= columnCount;
      const vector = createVector(range, isColumn, 0, evaluator);
      const results =
        resultRange === undefined
          ? createVector(
              range,
              isColumn,
              (isColumn ? columnCount : rowCount) - 1,
              evaluator,
            )
          : createVector(
              resultRange,
              getSize(resultRange).columnCount === 1,
              0,
              evaluator,
            );

      return evaluator.lift([value], (item) =>
        getFound(results, findSorted(vector, getSearched(item))),
      );
    },
    { arrayArguments: [1, 2] },
  ),
  MATCH: define(
    'value, range, [type]',
    'Rank of a value in a range: 0 for an exact match, 1 or -1 for the closest one if sorted',
    ([value, range, ...types], evaluator) => {
      const vector = createLine(range, evaluator);
      // An empty type is 0, unlike a missing one
      const [type] = types.length > 0 ? types : [1];

      return evaluator.lift([value, type], (item, matchType) => {
        const searchedValue = getSearched(item);
        const order = toNumber(matchType, evaluator.usesDates1904);

        return getRankOf(
          order === 0
            ? findExact(vector, searchedValue)
            : findSorted(vector, searchedValue, order < 0),
        );
      });
    },
  ),
  OFFSET: define(
    'reference, rows, columns, [height], [width]',
    'Range at a distance of another one',
    ([reference, ...sizes], evaluator) => {
      const { bottom, left, right, sheet, top } = getArea(reference);
      const [rows, columns, height, width] = sizes.map((size) => {
        const value = evaluator.toSingle(size);

        return value === undefined
          ? undefined
          : Math.trunc(toNumber(value, evaluator.usesDates1904));
      });
      const [firstRow, lastRow] = getSides(
        top + (rows ?? 0),
        height ?? bottom - top + 1,
        ROWS_MAX,
      );
      const [firstColumn, lastColumn] = getSides(
        left + (columns ?? 0),
        width ?? right - left + 1,
        COLUMNS_MAX,
      );

      return new Reference({
        bottom: lastRow,
        left: firstColumn,
        right: lastColumn,
        sheet,
        top: firstRow,
      });
    },
    { isVolatile: true },
  ),
  ROW: define(
    '[reference]',
    'Number of the row of a cell',
    ([reference], evaluator) => {
      if (reference === undefined) {
        return evaluator.row + 1;
      }
      const area = evaluator.workbook.clip(getArea(reference));
      const { bottom, top } = area;

      return evaluator.isSpread(area)
        ? Array.from({ length: bottom - top + 1 }, (_, index) => [
            top + index + 1,
          ])
        : top + 1;
    },
  ),
  ROWS: define('range', 'Number of rows of a range', ([value]) =>
    isError(value) ? value : getSize(value).rowCount,
  ),
  SEQUENCE: define(
    'rows, [columns], [start], [step]',
    'List of numbers that follow each other',
    (values, evaluator) => {
      const [rows, columns, start, step] = [0, 1, 2, 3].map((index) => {
        const value = evaluator.toSingle(values.at(index));

        return value === undefined
          ? 1
          : toNumber(value, evaluator.usesDates1904);
      });
      const rowCount = Math.trunc(rows);
      const columnCount = Math.trunc(columns);

      if (rowCount < 1 || columnCount < 1) {
        fail('#VALUE!');
      }
      if (rowCount * columnCount > ROWS_MAX) {
        fail('#NUM!');
      }
      return Array.from({ length: rowCount }, (_, row) =>
        Array.from(
          { length: columnCount },
          (__, column) => start + (row * columnCount + column) * step,
        ),
      );
    },
    DYNAMIC,
  ),
  SINGLE: define(
    'value',
    'Single value of a range, in line with the formula, like @A1:A9',
    ([value], evaluator) => evaluator.toSingle(value),
  ),
  SORT: define(
    'range, [index], [order], [by_column]',
    'Sorts a range by one of its columns, from the largest value if the order is -1',
    ([range, index, order, byColumn], evaluator) => {
      const isByColumn = toBoolean(evaluator.toSingle(byColumn));
      const matrix = evaluator.toMatrix(range);
      const lines = isByColumn ? transpose(matrix) : matrix;
      const indexes = evaluator.toMatrix(index ?? 1).flat();
      const orders = evaluator.toMatrix(order ?? 1).flat();
      const keys = indexes.map((value, rank) => {
        const column = getOffset(value, evaluator);

        if (column >= lines[0].length) {
          fail('#VALUE!');
        }
        return {
          isDescending: isDescending(orders[Math.min(rank, orders.length - 1)]),
          values: lines.map((line) => line[column]),
        };
      });
      const result = sortLines(lines, keys);

      return isByColumn ? transpose(result) : result;
    },
    DYNAMIC,
  ),
  SORTBY: define(
    'range, values, [order], …',
    'Sorts a range by the values of other ones, from the largest one if the order is -1',
    ([range, ...criteria], evaluator) => {
      const matrix = evaluator.toMatrix(range);
      const keys = criteria.flatMap((value, index) => {
        if (index % 2 === 1) {
          return [];
        }
        return {
          isDescending: isDescending(
            evaluator.toSingle(criteria.at(index + 1)),
          ),
          values: evaluator.toMatrix(value).flat(),
        };
      });
      const { length } = keys[0].values;

      if (keys.some(({ values }) => values.length !== length)) {
        fail('#VALUE!');
      }
      if (length === matrix.length) {
        return sortLines(matrix, keys);
      }
      return length === matrix[0].length
        ? transpose(sortLines(transpose(matrix), keys))
        : fail('#VALUE!');
    },
    DYNAMIC,
  ),
  TRANSPOSE: define(
    'range',
    'Swaps the rows and the columns',
    ([value], evaluator) => transpose(evaluator.toMatrix(value)),
    { isDynamic: true },
  ),
  UNIQUE: define(
    'range, [by_column], [exactly_once]',
    'Rows without the repeated ones',
    ([range, byColumn, exactlyOnce], evaluator) => {
      const isByColumn = toBoolean(evaluator.toSingle(byColumn));
      const isExactlyOnce = toBoolean(evaluator.toSingle(exactlyOnce));
      const matrix = evaluator.toMatrix(range);
      const lines = new Map<string, { count: number; line: Scalar[] }>();

      for (const line of isByColumn ? transpose(matrix) : matrix) {
        const key = JSON.stringify(line).toLowerCase();
        const entry = lines.get(key);

        if (entry) {
          entry.count++;
        } else {
          lines.set(key, { count: 1, line });
        }
      }
      const result = [...lines.values()]
        .filter(({ count }) => !isExactlyOnce || count === 1)
        .map(({ line }) => line);

      if (result.length === 0) {
        fail('#CALC!');
      }
      return isByColumn ? transpose(result) : result;
    },
    DYNAMIC,
  ),
  VLOOKUP: define(
    'value, table, column, [is_sorted]',
    'Searches a value in the first column, then gives the one of another column',
    (values, evaluator) => lookUp(values, evaluator, true),
  ),
  XLOOKUP: define(
    'value, range, result_range, [if_missing], [match_mode], [search_mode]',
    'Searches a value in a range, then gives the one at the same place in another range',
    ([value, range, results, ifMissing, matchMode, searchMode], evaluator) => {
      const vector = createLine(range, evaluator);
      const isColumn = getSize(range).columnCount === 1;
      const { columnCount, rowCount } = getSize(results);
      const searched = evaluator.toOperand(value);

      if (
        (isColumn ? rowCount : columnCount) !==
        (isColumn ? getSize(range).rowCount : getSize(range).columnCount)
      ) {
        fail('#VALUE!');
      }
      const find = (item: Scalar) =>
        findWithModes(vector, item, matchMode, searchMode, evaluator);
      const getResult = (index: number) =>
        isColumn
          ? getPart(results, index + 1, 0, evaluator)
          : getPart(results, 0, index + 1, evaluator);

      if (isMatrix(searched)) {
        return evaluator.lift([searched], (item) => {
          const index = find(item);

          return index < 0
            ? (evaluator.toSingle(ifMissing) ?? fail('#N/A'))
            : evaluator.toMatrix(getResult(index))[0][0];
        });
      }
      const index = find(searched);

      return index < 0 ? (ifMissing ?? fail('#N/A')) : getResult(index);
    },
  ),
  XMATCH: define(
    'value, range, [match_mode], [search_mode]',
    'Rank of a value in a range, with an exact match unless told otherwise',
    ([value, range, matchMode, searchMode], evaluator) => {
      const vector = createLine(range, evaluator);

      return evaluator.lift([value], (item) =>
        getRankOf(
          findWithModes(vector, item, matchMode, searchMode, evaluator),
        ),
      );
    },
  ),
};

/** Range that has to be a single row or column. */
function createLine(range: Value, evaluator: Evaluator): Vector {
  if (isError(range)) {
    fail(range.error);
  }
  const { columnCount, rowCount } = getSize(range);

  return columnCount === 1 || rowCount === 1
    ? createVector(range, columnCount === 1, 0, evaluator)
    : fail('#N/A');
}

function evaluateAddress(address: string, evaluator: Evaluator): Value {
  let expression: Expression;

  try {
    expression = parseFormula(address);
  } catch {
    return fail('#REF!');
  }
  if (!REFERENCE_TYPES.includes(expression.type)) {
    fail('#REF!');
  }
  const value = evaluator.evaluateArgument(expression);

  return value instanceof Reference ? value : fail('#REF!');
}

/**
 * The modes are the ones of XLOOKUP: 0 for an exact match, -1 for the closest value under,
 * 1 for the closest one above, 2 for wildcards, and 1 or -1 to search from the start or from the end.
 */
function findWithModes(
  vector: Vector,
  item: Scalar,
  matchMode: Value,
  searchMode: Value,
  evaluator: Evaluator,
): number {
  const value = getSearched(item);
  const [mode, direction] = [matchMode, searchMode].map((option) =>
    toNumber(evaluator.toSingle(option), evaluator.usesDates1904),
  );
  const { length } = vector;
  const isFromEnd = direction === -1;
  const line = isFromEnd
    ? createSimpleVector(length, (place) => vector.get(length - 1 - place))
    : vector;
  let index = findExact(line, value, mode === 2);

  if (index < 0 && Math.abs(mode) === 1) {
    // The values may not be sorted
    let closest: Scalar;

    for (let place = 0; place < length; place++) {
      spend(1);
      const other = line.get(place);

      if (
        getRank(other) === getRank(value) &&
        compare(other, value) * mode > 0 &&
        (closest === undefined || compare(other, closest) * mode < 0)
      ) {
        closest = other;
        index = place;
      }
    }
  }
  return index >= 0 && isFromEnd ? length - 1 - index : index;
}

function getFound(results: Vector, index: number): Scalar {
  return index >= 0 && index < results.length
    ? results.get(index)
    : fail('#N/A');
}

/** From a number that starts at 1. */
function getOffset(value: Scalar, evaluator: Evaluator): number {
  const index = Math.trunc(toNumber(value, evaluator.usesDates1904)) - 1;

  return index >= 0 ? index : fail('#VALUE!');
}

/** Cell of a range or, without a row or a column, all of them. A single number is the place in a row. */
function getPart(
  source: Value,
  rowValue: Scalar,
  columnValue: Scalar,
  evaluator: Evaluator,
): Value {
  const { columnCount, rowCount } = getSize(source);
  let [row, column] = [rowValue, columnValue].map((value) =>
    Math.trunc(toNumber(value, evaluator.usesDates1904)),
  );

  if (rowCount === 1 && columnValue === undefined) {
    [row, column] = [1, row];
  }
  if (row < 0 || column < 0) {
    fail('#VALUE!');
  }
  if (row > rowCount || column > columnCount) {
    fail('#REF!');
  }
  if (!(source instanceof Reference)) {
    const matrix = evaluator.toMatrix(source);
    const lines = row > 0 ? [matrix[row - 1]] : matrix;

    return column > 0 ? lines.map((line) => [line[column - 1]]) : lines;
  }
  const { bottom, left, right, sheet, top } = source.area;

  return new Reference({
    bottom: row > 0 ? top + row - 1 : bottom,
    left: column > 0 ? left + column - 1 : left,
    right: column > 0 ? left + column - 1 : right,
    sheet,
    top: row > 0 ? top + row - 1 : top,
  });
}

function getRankOf(index: number): number {
  return index >= 0 ? index + 1 : fail('#N/A');
}

/** An empty cell is searched as 0. */
function getSearched(value: Scalar): NonNullable<Scalar> {
  return isError(value) ? fail(value.error) : (value ?? 0);
}

/** First and last indexes, a negative size goes back. */
function getSides(start: number, size: number, max: number): [number, number] {
  const first = size < 0 ? start + size + 1 : start;
  const last = size < 0 ? start : start + size - 1;

  return size !== 0 && first >= 0 && last < max ? [first, last] : fail('#REF!');
}

function isDescending(order: Scalar): boolean {
  return order === -1;
}

function lookUp(
  [value, table, line, ...options]: Value[],
  evaluator: Evaluator,
  isColumn: boolean,
): Value {
  if (isError(table)) {
    return table;
  }
  const vector = createVector(table, isColumn, 0, evaluator);
  // An empty option is FALSE, unlike a missing one
  const [isSorted] = options.length > 0 ? options : [true];

  return evaluator.lift(
    [value, line, isSorted],
    (item, lineNumber, isClosest) => {
      const searchedValue = getSearched(item);
      const index = toBoolean(isClosest)
        ? findSorted(vector, searchedValue)
        : findExact(vector, searchedValue);

      return getFound(
        createVector(
          table,
          isColumn,
          getOffset(lineNumber, evaluator),
          evaluator,
        ),
        index,
      );
    },
  );
}

function sortLines(
  lines: Matrix,
  keys: { isDescending: boolean; values: Scalar[] }[],
): Matrix {
  return lines
    .map((_, index) => index)
    .sort((first, second) => {
      for (const { isDescending: isReversed, values } of keys) {
        const [left, right] = [values[first], values[second]];

        // The empty cells are always the last ones
        if (left === undefined || right === undefined) {
          if (left !== right) {
            return left === undefined ? 1 : -1;
          }
          continue;
        }
        const order = compare(left, right);

        if (order !== 0) {
          return isReversed ? -order : order;
        }
      }
      return first - second;
    })
    .map((index) => lines[index]);
}

function transpose(matrix: Matrix): Matrix {
  return matrix[0].map((_, column) => matrix.map((row) => row[column]));
}
