import { describe, expect, it } from 'vitest';

import { type TextLine } from '../../../types/Text';
import { getMovedOffset } from './getMovedOffset';

describe('getMovedOffset', () => {
  /** Letters 10 points wide, on lines 20 points high. */
  const lines = ['aa bb ', 'cc dd ', 'ee'].map((text, row): TextLine => ({
    angle: 0,
    height: 20,
    id: row,
    letters: Array.from(text, (letter, index) => ({
      charIndex: index,
      end: (index + 1) * 10,
      start: index * 10,
      text: letter,
    })),
    separator: row === 2 ? '\n' : '',
    width: text.length * 10,
    x: 0,
    y: row * 20,
  }));
  const press = (offset: number, key: string, isMeta = false) =>
    getMovedOffset(lines, offset, {
      altKey: false,
      ctrlKey: false,
      key,
      metaKey: isMeta,
    });

  it('goes up and down', () => {
    expect(press(2, 'ArrowDown')).toBe(8);
    expect(press(8, 'ArrowUp')).toBe(2);
    expect(press(11, 'ArrowDown')).toBe(14);
    expect(press(2, 'ArrowUp')).toBe(0);
    expect(press(12, 'ArrowDown')).toBe(14);
  });

  it('goes to the ends of the line', () => {
    expect(press(8, 'Home')).toBe(6);
    expect(press(8, 'End')).toBe(11);
    expect(press(8, 'ArrowRight', true)).toBe(11);
  });

  it('leaves the other keys to the field', () => {
    expect(press(8, 'ArrowLeft')).toBeUndefined();
    expect(press(8, 'a')).toBeUndefined();
  });
});
