import { type CellValue, type Range } from '../types/Workbook';
import {
  parseTableReference,
  type TableReference,
} from './helpers/parseTableReference';
import { type Token, tokenizeFormula } from './tokenizeFormula';

export type Expression =
  | (TableReference & { type: 'table' })
  | { argumentList: Expression[]; name: string; type: 'call' }
  | {
      /** From left to right, all with the same precedence. */
      first: Expression;
      rest: Operation[];
      type: 'operations';
    }
  | { name: string; sheetName?: string; type: 'name' }
  | { operand: Expression; type: 'negation' | 'percent' }
  | { range: Range; sheetName?: string; type: 'range' }
  | { type: 'array'; values: CellValue[][] }
  | { type: 'literal'; value: CellValue }
  | { type: 'missing' };

type Operation = { operand: Expression; operator: string };

/** From the ones that are applied last to the ones that are applied first, then the signs. */
const OPERATORS = [
  ['<', '<=', '<>', '=', '>', '>='],
  ['&'],
  ['+', '-'],
  ['*', '/'],
  ['^'],
];
/** The ones that make a reference with two others. */
export const REFERENCE_OPERATORS = [' ', ',', ':'];
const COMPLETE_STRING = /^"(?:[^"]|"")*"$/;
const NESTING_MAX = 200;
const FILE_PREFIXES = /^(?:_xl(?:fn|ws|pm|udf)\.)+/i;

/** @throws a SyntaxError if the formula makes no sense. */
export function parseFormula(formula: string): Expression {
  const tokens = tokenizeFormula(formula);
  let index = 0;
  let nesting = 0;

  function parseOperations(level: number): Expression {
    if (level === OPERATORS.length) {
      return parseSigned();
    }
    const first = parseOperations(level + 1);
    const rest: Operation[] = [];

    while (
      peek()?.type === 'operator' &&
      OPERATORS[level].includes(tokens[index].text)
    ) {
      const operator = tokens[index++].text;
      rest.push({ operand: parseOperations(level + 1), operator });
    }
    return rest.length > 0 ? { first, rest, type: 'operations' } : first;
  }

  function parseSigned(): Expression {
    if (skip('-')) {
      return { operand: parseSigned(), type: 'negation' };
    }
    if (skip('+')) {
      return parseSigned();
    }
    let operand = parseReferences();

    while (skip('%')) {
      operand = { operand, type: 'percent' };
    }
    return operand;
  }

  function parseReferences(): Expression {
    const first = parseOperand();
    const rest: Operation[] = [];

    while (
      peek()?.type === 'operator' &&
      (peek()?.text === ':' || peek()?.text.trim() === '')
    ) {
      const operator = tokens[index++].text.trim() || ' ';
      rest.push({ operand: parseOperand(), operator });
    }
    return rest.length > 0 ? { first, rest, type: 'operations' } : first;
  }

  function parseOperand(): Expression {
    if (skip('@')) {
      return { argumentList: [parseOperand()], name: 'SINGLE', type: 'call' };
    }
    const token = tokens.at(index++);

    if (!token) {
      throw new SyntaxError('The formula is not complete');
    }
    const operand = parseToken(token);

    return skip('#')
      ? { argumentList: [operand], name: 'ANCHORARRAY', type: 'call' }
      : operand;
  }

  function parseToken({ range, sheetName, text, type }: Token): Expression {
    if (text === '(') {
      return parseGroup();
    }
    if (text === '{') {
      return { type: 'array', values: parseArray() };
    }
    if (type === 'function') {
      return {
        argumentList: parseArguments(),
        name: getPlainName(text).toUpperCase(),
        type: 'call',
      };
    }
    if (type === 'name') {
      return {
        name: getPlainName(text.slice(text.lastIndexOf('!') + 1)),
        sheetName,
        type,
      };
    }
    if (type === 'table') {
      return { ...parseTableReference(text), type };
    }
    if (range) {
      return { range, sheetName, type: 'range' };
    }
    return { type: 'literal', value: parseLiteral({ text, type }) };
  }

  function parseGroup(): Expression {
    enter();
    const first = parseOperations(0);
    const rest: Operation[] = [];

    while (skip(',')) {
      rest.push({ operand: parseOperations(0), operator: ',' });
    }
    leave(')');

    return rest.length > 0 ? { first, rest, type: 'operations' } : first;
  }

  function parseArguments(): Expression[] {
    enter();
    index++;
    const argumentList: Expression[] = [];

    if (peek()?.text !== ')') {
      do {
        const text = peek()?.text;
        argumentList.push(
          text === ',' || text === ')'
            ? { type: 'missing' }
            : parseOperations(0),
        );
      } while (skip(','));
    }
    leave(')');

    return argumentList;
  }

  function parseArray(): CellValue[][] {
    const values: CellValue[][] = [[]];

    for (;;) {
      const isNegative = skip('-');
      const token = tokens.at(index++);
      const value = parseLiteral(token);

      values[values.length - 1].push(
        isNegative && typeof value === 'number' ? -value : value,
      );

      if (skip(';')) {
        values.push([]);
      } else if (!skip(',')) {
        break;
      }
    }
    if (!skip('}') || values.some((row) => row.length !== values[0].length)) {
      throw new SyntaxError('The array is not complete');
    }
    return values;
  }

  function enter() {
    if (++nesting > NESTING_MAX) {
      throw new SyntaxError('The formula has too many levels');
    }
  }

  function leave(bracket: string) {
    nesting--;

    if (!skip(bracket)) {
      throw new SyntaxError('A bracket is missing');
    }
  }

  function peek(): Token | undefined {
    return tokens.at(index);
  }

  function skip(text: string): boolean {
    const isNext = index < tokens.length && tokens[index].text === text;

    if (isNext) {
      index++;
    }
    return isNext;
  }

  const expression = parseOperations(0);

  if (index < tokens.length) {
    throw new SyntaxError('The formula goes on after its end');
  }
  return expression;
}

/** Name without the prefixes that the files give to what the first versions of Excel did not have. */
function getPlainName(name: string): string {
  return name.replace(FILE_PREFIXES, '');
}

function parseLiteral(
  token: Pick<Token, 'text' | 'type'> | undefined,
): CellValue {
  switch (token?.type) {
    case 'boolean':
      return token.text.toUpperCase() === 'TRUE';
    case 'error':
      return {
        error: token.text
          .slice(token.text.lastIndexOf('!', token.text.length - 2) + 1)
          .toUpperCase(),
      };
    case 'number': {
      const value = Number(token.text);

      if (Number.isFinite(value)) {
        return value;
      }
      break;
    }
    case 'string':
      if (COMPLETE_STRING.test(token.text)) {
        return token.text.slice(1, -1).replaceAll('""', '"');
      }
      break;
  }
  throw new SyntaxError('A value is missing');
}
