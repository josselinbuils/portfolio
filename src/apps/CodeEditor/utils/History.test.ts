import { describe, expect, it } from 'vitest';

import { type EditableState } from '../interfaces/EditableState';
import { createSelection } from './createSelection';
import { History } from './History';

function state(code: string, cursor = code.length): EditableState {
  return { code, selection: createSelection(cursor) };
}

describe('History', () => {
  it('has nothing to undo or redo when empty', () => {
    const history = new History();

    expect(history.undo('code')).toBeUndefined();
    expect(history.redo('code')).toBeUndefined();
  });

  it('undoes and redoes a change', () => {
    const history = new History();

    history.pushState(state(''), state('hello'));

    expect(history.undo('hello')).toEqual(state('', 0));
    expect(history.undo('')).toBeUndefined();
    expect(history.redo('')).toEqual(state('hello'));
    expect(history.redo('hello')).toBeUndefined();
  });

  it('groups consecutive characters of a word in one entry', () => {
    const history = new History();
    let code = '';

    for (const char of 'abc') {
      history.pushState(state(code), state(code + char));
      code += char;
    }

    expect(history.undo(code)?.code).toBe('');
  });

  it('drops the redo stack on a new change', () => {
    const history = new History();

    history.pushState(state(''), state('a '));
    history.pushState(state('a '), state('a b'));
    history.undo('a b');
    history.pushState(state('a '), state('a c'));

    expect(history.redo('a c')).toBeUndefined();
    expect(history.undo('a c')?.code).toBe('a ');
  });
});
