import { describe, expect, it } from 'vitest';

import { createSelection } from '@/apps/CodeEditor/utils/createSelection';

import { autoEditChange } from './autoEditChange';

function state(code: string, cursor: number) {
  return { code, selection: createSelection(cursor) };
}

describe('autoEditChange', () => {
  it('auto-closes brackets and quotes', () => {
    expect(autoEditChange(state('', 0), state('(', 1))).toEqual(state('()', 1));
    expect(autoEditChange(state('a = ', 4), state("a = '", 5))).toEqual(
      state("a = ''", 5),
    );
  });

  it('skips an auto-closed character typed again', () => {
    expect(autoEditChange(state('()', 1), state('())', 2))).toBeUndefined();
  });

  it('deletes both characters of an empty auto-close group', () => {
    expect(autoEditChange(state('()', 1), state(')', 0))).toEqual(state('', 0));
  });

  it('indents a new line inside brackets', () => {
    expect(autoEditChange(state('{}', 1), state('{\n}', 2))).toEqual(
      state('{\n  \n}', 4),
    );
  });

  it('keeps the indentation of the current line', () => {
    expect(
      autoEditChange(state('  foo();', 8), state('  foo();\n', 9)),
    ).toEqual(state('  foo();\n  ', 11));
  });

  it('keeps a pasted text as it is', () => {
    const pasted = state('a\nb', 3);

    expect(
      autoEditChange({ code: 'a;b', selection: createSelection(0, 3) }, pasted),
    ).toEqual(pasted);
  });
});
