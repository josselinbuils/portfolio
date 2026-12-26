import { type Evaluator } from '../helpers/Evaluator';
import {
  type Area,
  fail,
  isError,
  isMatrix,
  type Matrix,
  Reference,
  type Scalar,
  toBoolean,
  toNumber,
  toText,
  type Value,
} from '../helpers/values';
import { type Expression } from '../parseFormula';

export type FunctionDefinition = Options & {
  countMax: number;
  countMin: number;
  help: string;
  parameters: readonly string[];
} & ({ run: Run } | { runLazily: LazyRun });

export type FunctionDefinitions = Record<string, FunctionDefinition>;

type Kind = `${keyof Kinds}?` | keyof Kinds;

type Kinds = {
  /** Errors too. */
  any: Scalar;
  boolean: boolean;
  number: number;
  text: string;
  value: Scalar;
};

/** Receives the arguments before they are calculated. */
type LazyRun = (argumentList: Expression[], evaluator: Evaluator) => Value;

type Options = {
  /** Arguments whose ranges give all their values to the operators, even outside of an array formula. */
  arrayArguments?: readonly number[];
  /** Whether the result can fill any number of cells. */
  isDynamic?: boolean;
  /** Whether it has to be calculated again after any change. */
  isVolatile?: boolean;
};

type Run = ((values: Value[], evaluator: Evaluator) => Value) & {
  /** Whether each argument is a single value. */
  takesSingles?: boolean;
};

type Values<K extends readonly Kind[]> = {
  [I in keyof K]: K[I] extends `${infer N extends keyof Kinds}?`
    ? Kinds[N] | undefined
    : K[I] extends keyof Kinds
      ? Kinds[K[I]]
      : never;
};

/** The parameters are between square brackets if they are optional, and followed by dots if they repeat. */
export function define(
  parameters: string,
  help: string,
  run: Run,
  options?: Options,
): FunctionDefinition {
  return { ...describe(parameters, help), ...options, run };
}

export function defineLazy(
  parameters: string,
  help: string,
  runLazily: LazyRun,
  options?: Options,
): FunctionDefinition {
  return { ...describe(parameters, help), ...options, runLazily };
}

/**
 * Makes a function of single values, converted to the types that it expects,
 * which is applied to each cell of the arrays. A missing argument is undefined.
 */
export function each<const K extends readonly Kind[]>(
  kinds: K,
  run: (this: Evaluator, ...values: Values<K>) => Scalar,
): Run {
  // The values are converted to the types of the parameters
  const runWithScalars = run as (
    this: Evaluator,
    ...values: Scalar[]
  ) => Scalar;

  const runWithValues: Run = (values, evaluator) =>
    evaluator.lift(values, (...scalars) => {
      const result = runWithScalars.apply(
        evaluator,
        scalars.map((scalar, index) =>
          convert(scalar, kinds[index], evaluator.usesDates1904),
        ),
      );

      return typeof result === 'number' && !Number.isFinite(result)
        ? fail('#NUM!')
        : result;
    });

  return Object.assign(runWithValues, { takesSingles: true });
}

/** Calls back for each value that is not an empty cell. */
export function forEachValue(
  value: Value,
  callback: (value: Scalar) => void,
): void {
  if (value instanceof Reference) {
    value.areas.forEach(({ sheet, ...range }) =>
      sheet.forEach(range, callback),
    );
  } else if (isMatrix(value)) {
    value.forEach((row) => row.forEach((item) => callback(item)));
  } else {
    callback(value);
  }
}

/** For the functions that need cells and refuse the arrays. */
export function getArea(value: Value): Area {
  if (isError(value)) {
    fail(value.error);
  }
  return value instanceof Reference ? value.area : fail('#VALUE!');
}

/** Numbers of the arguments: in the cells and the arrays, the other values do not count. */
export function getNumbers(
  values: readonly Value[],
  { usesDates1904 }: Evaluator,
): number[] {
  const numbers: number[] = [];

  for (const value of values) {
    if (value instanceof Reference || isMatrix(value)) {
      forEachValue(value, (item) => {
        if (typeof item === 'number') {
          numbers.push(item);
        } else if (isError(item)) {
          fail(item.error);
        }
      });
    } else {
      numbers.push(toNumber(value, usesDates1904));
    }
  }
  return numbers;
}

/** Value of the first cell of a range, wherever the formula is. */
export function getTopLeft(value: Value): Scalar {
  if (value instanceof Reference) {
    const { left, sheet, top } = value.area;

    return sheet.read(top, left);
  }
  return isMatrix(value) ? value[0][0] : value;
}

/** Array whose size and values are both calculated, such as a list or a table. */
export function isList(value: Value): value is Matrix | Reference {
  return value instanceof Reference || isMatrix(value);
}

function convert(scalar: Scalar, kind: Kind, usesDates1904: boolean): Scalar {
  switch (kind) {
    case 'any':
    case 'any?':
      return scalar;
    case 'boolean':
    case 'boolean?':
      return toBoolean(scalar);
    case 'number':
    case 'number?':
      return toNumber(scalar, usesDates1904);
    case 'text':
    case 'text?':
      return toText(scalar);
    default:
      return isError(scalar) ? fail(scalar.error) : scalar;
  }
}

function describe(
  text: string,
  help: string,
): Pick<FunctionDefinition, 'countMax' | 'countMin' | 'help' | 'parameters'> {
  const parameters = text === '' ? [] : text.split(', ');

  return {
    countMax: text.includes('…') ? Number.POSITIVE_INFINITY : parameters.length,
    countMin: parameters.filter((name) => !/[[…]/.test(name)).length,
    help,
    parameters,
  };
}
