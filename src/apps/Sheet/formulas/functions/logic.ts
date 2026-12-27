import { broadcast } from '../helpers/broadcast';
import { type Evaluator } from '../helpers/Evaluator';
import {
  compare,
  fail,
  isError,
  isMatrix,
  type Scalar,
  toBoolean,
  type Value,
} from '../helpers/values';
import { type Expression } from '../parseFormula';
import {
  define,
  defineLazy,
  each,
  forEachValue,
  type FunctionDefinitions,
  isList,
} from './define';

const FALSE: Expression = { type: 'literal', value: false };

export const LOGICAL_FUNCTIONS: FunctionDefinitions = {
  AND: define('condition, …', 'TRUE if all the conditions are', (values) =>
    getBooleans(values).every(Boolean),
  ),
  FALSE: define('', 'The value FALSE', () => false),
  IF: defineLazy(
    'condition, if_true, [if_false]',
    'One value or another one, depending on a condition',
    ([condition, ifTrue, ifFalse = FALSE], evaluator) => {
      const value = evaluator.evaluateOperand(condition);

      return isMatrix(value)
        ? broadcast(
            [
              value,
              evaluator.evaluateArray(ifTrue),
              evaluator.evaluateArray(ifFalse),
            ],
            (item, first, second) => (toBoolean(item) ? first : second),
          )
        : evaluator.evaluate(toBoolean(value) ? ifTrue : ifFalse);
    },
  ),
  IFERROR: defineLazy(
    'value, if_error',
    'Replaces an error by another value',
    (argumentList, evaluator) => replace(argumentList, evaluator, isError),
  ),
  IFNA: defineLazy(
    'value, if_missing',
    'Replaces the error #N/A by another value',
    (argumentList, evaluator) =>
      replace(
        argumentList,
        evaluator,
        (value) => isError(value) && value.error === '#N/A',
      ),
  ),
  IFS: defineLazy(
    'condition, value, …',
    'Value of the first condition that is true',
    (argumentList, evaluator) => {
      for (let index = 0; index + 1 < argumentList.length; index += 2) {
        if (toBoolean(evaluateSingle(argumentList[index], evaluator))) {
          return evaluator.evaluate(argumentList[index + 1]);
        }
      }
      return fail('#N/A');
    },
  ),
  LET: defineLazy(
    'name, value, …, result',
    'Gives names to values used in a result',
    (argumentList, evaluator) =>
      evaluator.scope(() => {
        for (let index = 0; index + 2 < argumentList.length; index += 2) {
          const variable = argumentList[index];

          if (variable.type !== 'name') {
            return fail('#NAME?');
          }
          evaluator.setVariable(
            variable.name,
            evaluator.evaluateArgument(argumentList[index + 1]),
          );
        }
        return evaluator.evaluate(argumentList[argumentList.length - 1]);
      }),
  ),
  NOT: define(
    'condition',
    'TRUE if the condition is FALSE',
    each(['boolean'], (value) => !value),
  ),
  OR: define('condition, …', 'TRUE if one of the conditions is', (values) =>
    getBooleans(values).some(Boolean),
  ),
  SWITCH: defineLazy(
    'value, case, result, …',
    'Result of the first case equal to a value, then a last one for the others',
    ([value, ...cases], evaluator) => {
      const searchedValue = evaluateSingle(value, evaluator);

      if (isError(searchedValue)) {
        fail(searchedValue.error);
      }
      for (let index = 0; index + 1 < cases.length; index += 2) {
        const item = evaluateSingle(cases[index], evaluator);

        if (typeof item !== 'object' && compare(searchedValue, item) === 0) {
          return evaluator.evaluate(cases[index + 1]);
        }
      }
      return cases.length % 2 === 1
        ? evaluator.evaluate(cases[cases.length - 1])
        : fail('#N/A');
    },
  ),
  TRUE: define('', 'The value TRUE', () => true),
  XOR: define(
    'condition, …',
    'TRUE if an odd number of conditions are',
    (values) => getBooleans(values).filter(Boolean).length % 2 === 1,
  ),
};

function evaluateSingle(expression: Expression, evaluator: Evaluator): Scalar {
  const value = evaluator.evaluateOperand(expression);

  return isMatrix(value) ? value[0][0] : value;
}

/** Of the cells, only the ones that are numbers or booleans. */
function getBooleans(values: readonly Value[]): boolean[] {
  const booleans: boolean[] = [];

  for (const value of values) {
    if (isList(value)) {
      forEachValue(value, (item) => {
        if (isError(item)) {
          fail(item.error);
        }
        if (typeof item === 'boolean' || typeof item === 'number') {
          booleans.push(Boolean(item));
        }
      });
    } else {
      booleans.push(toBoolean(value));
    }
  }
  return booleans.length > 0 ? booleans : fail('#VALUE!');
}

function replace(
  [expression, replacement]: Expression[],
  evaluator: Evaluator,
  isReplaced: (value: Scalar) => boolean,
): Value {
  const value = evaluator.evaluateSafely(expression);

  if (isMatrix(value)) {
    return value.some((row) => row.some(isReplaced))
      ? broadcast(
          [value, evaluator.evaluateSafely(replacement)],
          (item, other) => (isReplaced(item) ? other : item),
        )
      : value;
  }
  return isReplaced(value) ? evaluator.evaluate(replacement) : value;
}
