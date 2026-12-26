import { type Range } from '../types/Workbook';
import { COLUMNS_MAX, parseColumnName, ROWS_MAX } from './addresses';

export type Token = {
  end: number;
  /** Cells of a reference. */
  range?: Range;
  /** Sheet written before a reference or a name. */
  sheetName?: string;
  start: number;
  text: string;
  type:
    | 'boolean'
    | 'bracket'
    | 'error'
    | 'function'
    | 'name'
    | 'number'
    | 'operator'
    | 'reference'
    | 'separator'
    | 'string'
    | 'table'
    | 'unknown';
};

const NAME = String.raw`[\p{L}_\\][\p{L}\p{N}_.\\?]*`;
const SHEET = String.raw`(?:'((?:[^']|'')+)'|((?:\[[^[\]]+\])?(?:[\p{L}\p{N}_][\p{L}\p{N}_.]*(?::[\p{L}_][\p{L}\p{N}_.]*)?)?))!`;
const CELL = String.raw`\$?([a-z]{1,3})\$?(\d{1,7})`;

const ERROR =
  /#(?:BLOCKED!|CALC!|CONNECT!|DIV\/0!|FIELD!|GETTING_DATA|N\/A|NAME\?|NULL!|NUM!|REF!|SPILL!|UNKNOWN!|VALUE!)/iy;
const FUNCTION = new RegExp(String.raw`${NAME}(?=\s*\()`, 'uy');
const NAME_ALONE = new RegExp(NAME, 'uy');
const NUMBER = /(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/iy;
const OPERATOR = /<>|<=|>=|[%&*+\-/:<=>@^]/y;
const REFERENCE = new RegExp(
  String.raw`(?:${CELL}(?::${CELL})?|\$?([a-z]{1,3}):\$?([a-z]{1,3})|\$?(\d{1,7}):\$?(\d{1,7}))(?![\p{L}\p{N}_.\\?([!])`,
  'iuy',
);
const SHEET_PREFIX = new RegExp(SHEET, 'uy');
const SPACES = /\s+/y;
const STRING = /"(?:[^"]|"")*"?/y;

/** Never fails: what makes no sense is unknown, so that a formula being typed can be shown. */
export function tokenizeFormula(formula: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  function match(pattern: RegExp, start = index): RegExpExecArray | null {
    pattern.lastIndex = start;

    return pattern.exec(formula);
  }

  function push(
    type: Token['type'],
    end: number,
    details?: Pick<Token, 'range' | 'sheetName'>,
  ) {
    tokens.push({
      end,
      start: index,
      text: formula.slice(index, end),
      type,
      ...details,
    });
    index = end;
  }

  while (index < formula.length) {
    const character = formula[index];

    if (/\s/.test(character)) {
      const end = index + (match(SPACES)?.[0].length ?? 1);

      if (isEndOfOperand(tokens.at(-1)) && isStartOfOperand(formula[end])) {
        push('operator', end);
      }
      index = end;
      continue;
    }
    if (character === '"') {
      push('string', index + (match(STRING)?.[0].length ?? 1));
      continue;
    }
    if (character === '#') {
      const error = match(ERROR);

      if (error) {
        push('error', index + error[0].length);
      } else {
        // The cells that a formula fills, such as A1#
        push(
          tokens.at(-1)?.type === 'reference' ? 'operator' : 'unknown',
          index + 1,
        );
      }
      continue;
    }
    if ('(){}'.includes(character)) {
      push('bracket', index + 1);
      continue;
    }
    if (character === ',' || character === ';') {
      push('separator', index + 1);
      continue;
    }
    const operator = match(OPERATOR);

    if (operator) {
      push('operator', index + operator[0].length);
      continue;
    }
    const sheet = match(SHEET_PREFIX);
    const sheetName = sheet
      ? ((sheet[1] as string | undefined)?.replaceAll("''", "'") ?? sheet[2])
      : undefined;
    const start = index + (sheet?.[0].length ?? 0);
    const reference = match(REFERENCE, start);
    const range = reference && getRange(reference);

    if (range) {
      push('reference', start + reference[0].length, { range, sheetName });
      continue;
    }
    if (sheet) {
      const error = match(ERROR, start);
      const name = match(NAME_ALONE, start);

      if (error) {
        push('error', start + error[0].length, { sheetName });
      } else if (name) {
        push('name', start + name[0].length, { sheetName });
      } else {
        push('unknown', start);
      }
      continue;
    }
    const number = match(NUMBER);

    if (number) {
      push('number', index + number[0].length);
      continue;
    }
    const functionName = match(FUNCTION);

    if (functionName) {
      push('function', index + functionName[0].length);
      continue;
    }
    const name = match(NAME_ALONE);
    const nameEnd = index + (name?.[0].length ?? 0);

    if (formula[nameEnd] === '[') {
      push('table', getBracketEnd(formula, nameEnd));
    } else if (name) {
      push(/^(?:false|true)$/i.test(name[0]) ? 'boolean' : 'name', nameEnd);
    } else {
      push('unknown', index + 1);
    }
  }
  return tokens;
}

/** Index after the bracket that closes the one at an index, in which quotes escape brackets. */
function getBracketEnd(formula: string, start: number): number {
  let depth = 0;

  for (let index = start; index < formula.length; index++) {
    const character = formula[index];

    if (character === "'") {
      index++;
    } else if (character === '[') {
      depth++;
    } else if (character === ']' && --depth === 0) {
      return index + 1;
    }
  }
  return formula.length;
}

function getRange(match: RegExpExecArray): Range | undefined {
  // A group that does not match is undefined
  const [, left, top, right = left, bottom = top, ...lines] = match as (
    string | undefined
  )[];
  const [firstColumn, lastColumn, firstRow, lastRow] = lines;
  const columns =
    firstRow === undefined
      ? [left ?? firstColumn ?? '', right ?? lastColumn ?? ''].map(
          parseColumnName,
        )
      : [0, COLUMNS_MAX - 1];
  const rows =
    firstColumn === undefined
      ? [top ?? firstRow, bottom ?? lastRow].map((row) => Number(row) - 1)
      : [0, ROWS_MAX - 1];
  const range = {
    bottom: Math.max(rows[0], rows[1]),
    left: Math.min(columns[0], columns[1]),
    right: Math.max(columns[0], columns[1]),
    top: Math.min(rows[0], rows[1]),
  };

  return range.top >= 0 && range.bottom < ROWS_MAX && range.right < COLUMNS_MAX
    ? range
    : undefined;
}

function isEndOfOperand(token: Token | undefined): boolean {
  return (
    token !== undefined &&
    (['error', 'name', 'reference', 'table'].includes(token.type) ||
      token.text === ')' ||
      token.text === '#')
  );
}

function isStartOfOperand(character: string | undefined): boolean {
  return character !== undefined && /[\p{L}\p{N}$'(_[\\]/u.test(character);
}
