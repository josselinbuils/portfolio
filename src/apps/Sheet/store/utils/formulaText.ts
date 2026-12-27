import {
  getAddress,
  getColumnName,
  quoteSheetName,
} from '../../formulas/addresses';
import { type Token, tokenizeFormula } from '../../formulas/tokenizeFormula';
import { type Range } from '../../types/Workbook';
import {
  getTopLeft,
  isSingleCell,
  isWholeColumns,
  isWholeRows,
} from './ranges';

const ADDRESS = /^(\$?)([a-z]*)(\$?)(\d*)$/i;

/** What the next reference can follow. */
const BEFORE_REFERENCE = /[=(,;+\-*/^&<>:{]\s*$/;

/** Closes the brackets, and writes the names as the files do. */
export function completeFormula(text: string): string {
  const formula = text.slice(1);
  let depth = 0;
  let end = 0;
  let result = '=';

  for (const token of tokenizeFormula(formula)) {
    if (token.text === '(') {
      depth++;
    } else if (token.text === ')') {
      depth--;
    }
    // The name of a sheet stays as it is
    const nameStart = token.start + token.text.lastIndexOf('!') + 1;
    const name = formula.slice(nameStart, token.end);

    result +=
      formula.slice(end, nameStart) +
      (['boolean', 'function', 'reference'].includes(token.type)
        ? name.toUpperCase()
        : name);
    end = token.end;
  }
  return (
    (result + formula.slice(end)).trimEnd() + ')'.repeat(Math.max(depth, 0))
  );
}

/** Goes from A1 to $A$1, A$1, $A1 then A1, for the reference at a position. */
export function cycleReference(
  text: string,
  position: number,
): { position: number; text: string } | undefined {
  const reference = getReferences(text).find(
    ({ end, start }) => position >= start && position <= end,
  );

  if (!reference) {
    return;
  }
  const { end, start } = reference;
  const addressStart = Math.max(text.lastIndexOf('!', end - 1) + 1, start);
  const newAddress = text
    .slice(addressStart, end)
    .split(':')
    .map(cycleAddress)
    .join(':');

  return {
    position: addressStart + newAddress.length,
    text: text.slice(0, addressStart) + newAddress + text.slice(end),
  };
}

/** The function whose arguments are being typed at a position. */
export function getOpenFunction(
  text: string,
  position: number,
): { argumentIndex: number; name: string } | undefined {
  const functions: { argumentIndex: number; name: string }[] = [];
  let name = '';

  for (const token of getTokens(text)) {
    if (token.start >= position) {
      break;
    }
    if (token.text === '(') {
      functions.push({ argumentIndex: 0, name });
    } else if (token.text === ')') {
      functions.pop();
    } else if (token.type === 'separator') {
      const lastFunction = functions.at(-1);

      if (lastFunction) {
        lastFunction.argumentIndex++;
      }
    }
    name = token.type === 'function' ? token.text.toUpperCase() : '';
  }
  return functions.findLast((openFunction) => openFunction.name !== '');
}

/** Of what is typed in a cell, with their positions in it. */
export function getReferences(
  text: string,
): (Pick<Token, 'end' | 'sheetName' | 'start'> & { range: Range })[] {
  return getTokens(text).flatMap(({ range, ...token }) =>
    range ? [{ ...token, range }] : [],
  );
}

export function getReferenceText(range: Range, sheetName?: string): string {
  const { bottom, left, right, top } = range;
  const prefix = sheetName === undefined ? '' : `${quoteSheetName(sheetName)}!`;

  if (isWholeColumns(range)) {
    return `${prefix}${getColumnName(left)}:${getColumnName(right)}`;
  }
  if (isWholeRows(range)) {
    return `${prefix}${top + 1}:${bottom + 1}`;
  }
  const start = prefix + getAddress(getTopLeft(range));

  return isSingleCell(range)
    ? start
    : `${start}:${getAddress({ column: right, row: bottom })}`;
}

/** Beginning of the name of a function at a position. */
export function getTypedName(
  text: string,
  position: number,
): { name: string; start: number } | undefined {
  const token = getTokens(text).find(({ end }) => end === position);

  return token?.type === 'name' && token.sheetName === undefined
    ? { name: token.text.toUpperCase(), start: token.start }
    : undefined;
}

export function isFormula(text: string): boolean {
  return text.length > 1 && text.startsWith('=');
}

export function isReferenceExpected(text: string, position: number): boolean {
  return (
    text.startsWith('=') &&
    BEFORE_REFERENCE.test(text.slice(0, position)) &&
    !/^[\p{L}\p{N}$'"_]/u.test(text.slice(position)) &&
    !getTokens(text).some(
      ({ end, start, type }) =>
        type === 'string' && start < position && end >= position,
    )
  );
}

function cycleAddress(address: string): string {
  const [, columnSign, column, rowSign, row] = ADDRESS.exec(address) ?? [];

  if (!column || !row) {
    return address.startsWith('$') ? address.slice(1) : `$${address}`;
  }
  if (columnSign && rowSign) {
    return `${column}$${row}`;
  }
  if (columnSign) {
    return column + row;
  }
  return rowSign ? `$${column}${row}` : `$${column}$${row}`;
}

function getTokens(text: string): Token[] {
  return text.startsWith('=')
    ? tokenizeFormula(text.slice(1)).map((token) => ({
        ...token,
        end: token.end + 1,
        start: token.start + 1,
      }))
    : [];
}
