import { ScriptTarget, transpile } from 'typescript';
import { describe, expect, it } from 'vitest';

import { locateError } from './locateError';

describe('locateError', () => {
  const code = `\
interface Grid {
  flat(): number[];
}

// Removed types move the lines
const cells = (grid: Grid, size: number) =>
  grid.flat().map((cell: number) => cell.missing.call(size));
`;
  const executedCode = transpile(code, {
    inlineSourceMap: true,
    target: ScriptTarget.Latest,
  });

  /** Position of a text, both numbers starting at 1. */
  function locate(text: string, source: string): [number, number] {
    const lines = source.slice(0, source.indexOf(text)).split('\n');
    return [lines.length, lines.at(-1)!.length + 1];
  }

  it.each(['grid.flat', 'missing', 'call('])(
    'gives the position of %s in the code of the user',
    (text) => {
      const [line, column] = locate(text, executedCode);
      const [sourceLine, sourceColumn] = locate(text, code);

      expect(sourceLine).not.toBe(line);
      expect(
        locateError(
          `Oops\n    at ${line}:${column}\n    at level 1`,
          executedCode,
        ),
      ).toBe(
        `Oops\n    at line ${sourceLine}, column ${sourceColumn}\n    at level 1`,
      );
    },
  );

  it('keeps the position in a code executed as it is', () => {
    expect(locateError('Oops\n    at 2:3', 'a;\n  b();')).toBe(
      'Oops\n    at line 2, column 3',
    );
  });

  it('keeps a message without any position', () => {
    expect(locateError('Oops', executedCode)).toBe('Oops');
  });
});
