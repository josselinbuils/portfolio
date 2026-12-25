import { describe, expect, it } from 'vitest';

import { getKeyAction } from './getKeyAction';

describe('getKeyAction', () => {
  const modifiers = { altKey: false, ctrlKey: false, metaKey: false };

  it('takes L and R as letters only while typing a code', () => {
    expect(getKeyAction({ ...modifiers, key: 'l' }, false)).toEqual({
      type: 'loupe',
    });
    expect(getKeyAction({ ...modifiers, key: 'l' }, true)).toEqual({
      character: 'L',
      type: 'type',
    });
  });

  it('leaves the shortcuts and the other keys to the browser', () => {
    expect(
      getKeyAction({ ...modifiers, key: 'r', metaKey: true }, false),
    ).toBeUndefined();
    expect(getKeyAction({ ...modifiers, key: 'Tab' }, true)).toBeUndefined();
  });
});
