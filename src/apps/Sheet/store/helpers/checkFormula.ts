import { type FunctionDefinition } from '../../formulas/functions/define';
import { getFunction } from '../../formulas/functions/getFunction';
import { parseTableReference } from '../../formulas/helpers/parseTableReference';
import {
  type Expression,
  parseFormula,
  REFERENCE_OPERATORS,
} from '../../formulas/parseFormula';
import { type Token, tokenizeFormula } from '../../formulas/tokenizeFormula';
import { type Position, type Sheet, type Workbook } from '../../types/Workbook';
import { isInRange } from '../utils/ranges';

const ARGUMENTS_MAX = 255;
const FORMULA_LENGTH_MAX = 8192;
const TEXT_LENGTH_MAX = 255;

/** @throws when a formula makes no sense, or when the other spreadsheet apps would refuse it. */
export function checkFormula(
  formula: string,
  { sheets, tables }: Workbook,
  sheet: Sheet,
  position: Position,
  /** What it already mentions can stay, such as another file. */
  previousFormula = '',
): void {
  const knownNames = new Set([
    ...sheets.map(({ name }) => name.toLowerCase()),
    ...tokenizeFormula(previousFormula).map(getPlace),
  ]);

  function isRight(token: Token): boolean {
    const { sheetName, text, type } = token;

    if (type === 'string') {
      return text.slice(1, -1).replaceAll('""', '"').length <= TEXT_LENGTH_MAX;
    }
    if (knownNames.has(getPlace(token))) {
      return true;
    }
    if (type !== 'table') {
      return (sheetName ?? '')
        .split(':')
        .every((name) => name === '' || knownNames.has(name.toLowerCase()));
    }
    const { columns = [], tableName } = parseTableReference(text);
    const table = tables.find(({ name, range, sheetId }) =>
      tableName === undefined
        ? sheetId === sheet.id && isInRange(range, position)
        : name.toLowerCase() === tableName.toLowerCase(),
    );

    return (
      table !== undefined &&
      columns.every((column) =>
        table.columns.some(
          (name) => name.toLowerCase() === column.toLowerCase(),
        ),
      )
    );
  }

  if (
    formula.length > FORMULA_LENGTH_MAX ||
    !tokenizeFormula(formula).every(isRight)
  ) {
    throw new Error('This formula makes no sense');
  }
  checkCalls(parseFormula(formula));
}

function canBeRange(expression: Expression): boolean {
  switch (expression.type) {
    case 'array':
    case 'negation':
    case 'percent':
      return false;
    case 'literal':
      return typeof expression.value === 'object';
    case 'operations':
      return REFERENCE_OPERATORS.includes(expression.rest[0].operator);
    default:
      return true;
  }
}

/** Checks the arguments of the functions that the app knows. */
function checkCalls(expression: Expression): void {
  switch (expression.type) {
    case 'call': {
      const { argumentList, name } = expression;
      const {
        countMax,
        countMin,
        parameters,
      }: Pick<FunctionDefinition, 'countMax' | 'countMin' | 'parameters'> =
        getFunction(name) ?? {
          countMax: ARGUMENTS_MAX,
          countMin: 0,
          parameters: [],
        };
      const takesRanges =
        name === 'COUNTBLANK' || parameters.includes('criterion');

      if (
        argumentList.length < countMin ||
        argumentList.length > Math.min(countMax, ARGUMENTS_MAX) ||
        argumentList.some(
          (argument, index) =>
            takesRanges &&
            getParameter(parameters, index).includes('range') &&
            !canBeRange(argument),
        )
      ) {
        throw new Error('This function has the wrong arguments');
      }
      argumentList.forEach(checkCalls);
      break;
    }
    case 'negation':
    case 'percent':
      checkCalls(expression.operand);
      break;
    case 'operations':
      checkCalls(expression.first);
      expression.rest.forEach(({ operand }) => checkCalls(operand));
      break;
  }
}

/** The dots at the end repeat the two parameters before them. */
function getParameter(parameters: readonly string[], index: number): string {
  const repeatedIndex = parameters.length - 3;

  return parameters.at(-1) === '…' && index > repeatedIndex
    ? parameters[repeatedIndex + ((index - repeatedIndex) % 2)]
    : parameters[index];
}

/** Sheet or table that a part of a formula mentions, in lowercase. */
function getPlace({ sheetName, text, type }: Token): string {
  return (
    sheetName ?? (type === 'table' ? `${text.split('[')[0]}[` : '')
  ).toLowerCase();
}
