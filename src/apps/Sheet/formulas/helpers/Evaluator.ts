import { getFunction } from '../functions/getFunction';
import { type Expression, REFERENCE_OPERATORS } from '../parseFormula';
import { broadcast, checkMatrixSize, runSafely } from './broadcast';
import { calculateOperation } from './calculateOperation';
import { type FormulaNode } from './FormulaNode';
import { type SheetValues } from './SheetValues';
import { UnsupportedError } from './UnsupportedError';
import {
  type Area,
  fail,
  isMatrix,
  type Matrix,
  Reference,
  type Scalar,
  toNumber,
  type Value,
} from './values';
import { type WorkbookValues } from './WorkbookValues';

/** Result of an addition so small next to its numbers that it is only the error of the binary numbers. */
const EPSILON = 2 ** -48;
const NAME_NESTING_MAX = 50;

/** Calculates a formula for its cell. */
export class Evaluator {
  column = 0;
  /** Whether a range gave all its values only because of the kind of the formula. */
  hasSpread = false;
  row = 0;
  sheet!: SheetValues;
  readonly workbook: WorkbookValues;
  get usesDates1904(): boolean {
    return this.workbook.usesDates1904;
  }
  /** Whether the ranges give all their values to the operators in any kind of formula. */
  private isArrayArgument = false;
  /** Whether they do it everywhere, instead of giving the one in line with the cell. */
  private isArrayFormula = false;
  private lastSumSize = 0;
  private nameNesting = 0;
  /** Of the names, as they can use each other many times. */
  private nameValues = new Map<string, Value>();

  private variables = new Map<string, Value>();

  constructor(workbook: WorkbookValues) {
    this.workbook = workbook;
  }

  /** @throws a FormulaError, a PendingError or an UnsupportedError. */
  calculate(node: FormulaNode, tree: Expression): Matrix | Scalar {
    this.start(node);
    const value = this.evaluate(tree);
    const result =
      value instanceof Reference && node.isDynamic
        ? this.toMatrix(value)
        : this.toOperand(value);

    if (isMatrix(result)) {
      return result.map((values) => values.map((item) => item ?? 0));
    }
    if (
      typeof result === 'number' &&
      tree.type === 'operations' &&
      ['+', '-'].includes(tree.rest[tree.rest.length - 1].operator) &&
      Math.abs(result) < this.lastSumSize * EPSILON
    ) {
      return 0;
    }
    return result ?? 0;
  }

  evaluate(expression: Expression): Value {
    switch (expression.type) {
      case 'array':
        return expression.values;
      case 'call':
        return this.call(expression.name, expression.argumentList);
      case 'literal':
        return expression.value;
      case 'missing':
        return undefined;
      case 'name':
        return this.evaluateName(expression.name, expression.sheetName);
      case 'negation':
        return this.calculateNumber(expression.operand, (value) => -value);
      case 'operations':
        return this.evaluateOperations(expression);
      case 'percent':
        return this.calculateNumber(expression.operand, (value) => value / 100);
      case 'range': {
        const { range, sheetName } = expression;

        return new Reference(
          ...this.getSheets(sheetName).map((sheet) => ({ ...range, sheet })),
        );
      }
      case 'table':
        return new Reference(
          this.workbook.getTableArea(expression, this.sheet, this),
        );
    }
  }

  /** Gives the errors as values. */
  evaluateArgument(
    expression: Expression,
    isArrayArgument = this.isArrayArgument,
  ): Value {
    const { isArrayArgument: wasArrayArgument } = this;
    this.isArrayArgument = isArrayArgument;

    try {
      return runSafely(() => this.evaluate(expression));
    } finally {
      this.isArrayArgument = wasArrayArgument;
    }
  }

  /** All the values of an argument, because of another one that is an array. */
  evaluateArray(expression: Expression): Matrix | Scalar {
    const value = this.evaluateArgument(expression, true);

    return value instanceof Reference
      ? runSafely(() => this.toMatrix(value))
      : value;
  }

  /** Value where a single one is expected, which stays an array in an array formula. */
  evaluateOperand(expression: Expression): Matrix | Scalar {
    if (expression.type === 'range') {
      const { bottom, left, right, top } = expression.range;
      const [sheet, ...others] = this.getSheets(expression.sheetName);

      if (top === bottom && left === right && others.length === 0) {
        return sheet.read(top, left);
      }
    }
    return this.toOperand(this.evaluate(expression));
  }

  /** Value where a single one is expected, with the errors as values. */
  evaluateSafely(expression: Expression): Matrix | Scalar {
    return runSafely(() => this.evaluateOperand(expression));
  }

  /** At least one, or several ones for a name such as Jan:Mar. */
  getSheets(name: string | undefined): readonly SheetValues[] {
    if (name === undefined) {
      return [this.sheet];
    }
    // Another file
    if (name.includes('[')) {
      throw UnsupportedError.instance;
    }
    const sheets = this.workbook.getSheets(name);

    return sheets.length > 0 ? sheets : fail('#REF!');
  }

  /** Whether a range has to give all its values where a single one is expected. */
  isSpread({ bottom, left, right, top }: Area): boolean {
    const isSpread =
      (this.isArrayArgument || this.isArrayFormula) &&
      (top < bottom || left < right);
    this.hasSpread ||= isSpread && !this.isArrayArgument;

    return isSpread;
  }

  /** Applies a function to values, one by one if there are arrays. */
  lift(
    values: readonly Value[],
    run: (...scalars: Scalar[]) => Scalar,
  ): Matrix | Scalar {
    const operands = values.map((value) => this.toOperand(value));

    return operands.some(isMatrix)
      ? broadcast(operands, run)
      : run(...(operands as Scalar[]));
  }

  /**
   * Cells that a formula gives, whatever they contain.
   * @throws the same errors as `calculate`.
   */
  locate(node: FormulaNode, tree: Expression): readonly Area[] {
    this.start(node);
    const value = this.evaluate(tree);

    return value instanceof Reference ? value.areas : [];
  }

  /** The variables set by the function only exist until its end. */
  scope(run: () => Value): Value {
    const { variables } = this;
    this.variables = new Map(variables);

    try {
      return run();
    } finally {
      this.variables = variables;
    }
  }

  setVariable(name: string, value: Value): void {
    this.variables.set(name.toLowerCase(), value);
  }

  /** All the values of an argument. */
  toMatrix(value: Value): Matrix {
    if (isMatrix(value)) {
      return value;
    }
    if (!(value instanceof Reference)) {
      return [[value]];
    }
    const { bottom, left, right, sheet, top } = this.workbook.clip(value.area);
    const rowCount = Math.max(bottom - top, 0) + 1;
    const columnCount = right - left + 1;

    checkMatrixSize(rowCount, columnCount);
    const range = { bottom, left, right, top };

    return Array.from({ length: rowCount }, (_, y) =>
      Array.from({ length: columnCount }, (__, x) =>
        sheet.read(top + y, left + x, range),
      ),
    );
  }

  toOperand(value: Value): Matrix | Scalar {
    if (!(value instanceof Reference)) {
      return value;
    }
    return this.isSpread(value.area)
      ? this.toMatrix(value)
      : this.toSingle(value);
  }

  /** Value where only a single one makes sense, even in an array formula. */
  toSingle(value: Value): Scalar {
    if (!(value instanceof Reference)) {
      return isMatrix(value) ? value[0][0] : value;
    }
    const { bottom, left, right, sheet, top } = value.area;

    return top === bottom && left === right
      ? sheet.read(top, left)
      : this.intersect(value.area);
  }

  private calculateNumber(
    operand: Expression,
    calculate: (value: number) => number,
  ): Matrix | Scalar {
    return this.lift([this.evaluateOperand(operand)], (value) =>
      calculate(toNumber(value, this.usesDates1904)),
    );
  }

  private call(name: string, argumentList: Expression[]): Value {
    const definition = getFunction(name);

    if (!definition) {
      throw UnsupportedError.instance;
    }
    const { arrayArguments, countMax, countMin } = definition;

    if (argumentList.length < countMin || argumentList.length > countMax) {
      fail('#N/A');
    }
    const result =
      'runLazily' in definition
        ? definition.runLazily(argumentList, this)
        : definition.run(
            argumentList.map((argument, index) =>
              this.evaluateArgument(
                argument,
                this.isArrayArgument || arrayArguments?.includes(index),
              ),
            ),
            this,
          );

    return typeof result === 'number' && !Number.isFinite(result)
      ? fail('#NUM!')
      : result;
  }

  private evaluateName(name: string, sheetName: string | undefined): Value {
    const key = name.toLowerCase();

    if (sheetName === undefined && this.variables.has(key)) {
      return this.variables.get(key);
    }
    const [sheet] = this.getSheets(sheetName);
    const valueKey = `${sheet.sheet.id}!${key}`;

    if (this.nameValues.has(valueKey)) {
      return this.nameValues.get(valueKey);
    }
    const formula = this.workbook.getName(name, sheet);

    if (formula === undefined) {
      return this.workbook.getTable(name)
        ? new Reference(
            this.workbook.getTableArea(
              { parts: [], tableName: name },
              this.sheet,
              this,
            ),
          )
        : fail('#NAME?');
    }
    if (this.nameNesting >= NAME_NESTING_MAX) {
      fail('#REF!');
    }
    const expression = this.workbook.parseName(formula, this);

    if (!expression) {
      throw UnsupportedError.instance;
    }
    const { variables } = this;
    this.nameNesting++;
    this.variables = new Map();

    try {
      const value = this.evaluateArgument(expression, true);
      this.nameValues.set(valueKey, value);

      return value;
    } finally {
      this.nameNesting--;
      this.variables = variables;
    }
  }

  private evaluateOperations({
    first,
    rest,
  }: Extract<Expression, { type: 'operations' }>): Value {
    if (REFERENCE_OPERATORS.includes(rest[0].operator)) {
      return rest.reduce(
        (reference, { operand, operator }) =>
          combine(operator, reference, this.evaluateReference(operand)),
        this.evaluateReference(first),
      );
    }
    let result = this.evaluateOperand(first);

    for (const { operand, operator } of rest) {
      const right = this.evaluateOperand(operand);

      if (isMatrix(result) || isMatrix(right)) {
        result = broadcast([result, right], (left, value) =>
          calculateOperation(operator, left, value, this.usesDates1904),
        );
      } else {
        if (typeof result === 'number') {
          this.lastSumSize = Math.abs(result);
        }
        result = calculateOperation(
          operator,
          result,
          right,
          this.usesDates1904,
        );
      }
    }
    return result;
  }

  private evaluateReference(expression: Expression): Reference {
    const value = this.evaluate(expression);

    return value instanceof Reference ? value : fail('#VALUE!');
  }

  /** Cell of a range that is in the same row or column as the formula. */
  private intersect({ bottom, left, right, sheet, top }: Area): Scalar {
    if (left === right && this.row >= top && this.row <= bottom) {
      return sheet.read(this.row, left);
    }
    return top === bottom && this.column >= left && this.column <= right
      ? sheet.read(top, this.column)
      : fail('#VALUE!');
  }

  private start({ cell, column, isDynamic, row, sheet }: FormulaNode): void {
    this.column = column;
    this.hasSpread = false;
    this.isArrayArgument = false;
    this.isArrayFormula = isDynamic || cell.arrayRange !== undefined;
    this.nameNesting = 0;
    this.nameValues = new Map();
    this.row = row;
    this.sheet = sheet;
    this.variables = new Map();
  }
}

/** Applies the operators that make a reference with two others. */
function combine(
  operator: string,
  left: Reference,
  right: Reference,
): Reference {
  if (operator === ',') {
    return new Reference(...left.areas, ...right.areas);
  }
  const { area } = left;
  const { area: otherArea } = right;

  if (area.sheet !== otherArea.sheet) {
    fail('#VALUE!');
  }
  if (operator === ':') {
    return new Reference({
      bottom: Math.max(area.bottom, otherArea.bottom),
      left: Math.min(area.left, otherArea.left),
      right: Math.max(area.right, otherArea.right),
      sheet: area.sheet,
      top: Math.min(area.top, otherArea.top),
    });
  }
  const intersection = {
    bottom: Math.min(area.bottom, otherArea.bottom),
    left: Math.max(area.left, otherArea.left),
    right: Math.min(area.right, otherArea.right),
    sheet: area.sheet,
    top: Math.max(area.top, otherArea.top),
  };

  return intersection.top <= intersection.bottom &&
    intersection.left <= intersection.right
    ? new Reference(intersection)
    : fail('#NULL!');
}
