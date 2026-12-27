import { describe, expect, it } from 'vitest';

import { type CellStyle } from '../../types/CellStyle';
import { getTurnedSize, wrapText } from './text';

describe('getTurnedSize', () => {
  const turn = (rotation: number) => {
    const style = { rotation } as CellStyle;
    const { height, width } = getTurnedSize(style, 100, 20);

    return [width, height].map(Math.round);
  };

  it('swaps the width and the height of a vertical text', () => {
    expect(turn(90)).toEqual([20, 100]);
    expect(turn(180)).toEqual([20, 100]);
  });

  it('takes as much room on both sides', () => {
    expect(turn(45)).toEqual([85, 85]);
    expect(turn(135)).toEqual([85, 85]);
  });
});

describe('wrapText', () => {
  const wrap = (text: string, width: number) =>
    wrapText(text, width, ({ length }) => length);

  it('cuts between the words', () => {
    expect(wrap('one two three', 7)).toEqual(['one two', 'three']);
  });

  it('cuts the words that are too long', () => {
    expect(wrap('a abcdefgh', 4)).toEqual(['a', 'abcd', 'efgh']);
  });

  it('keeps the line breaks', () => {
    expect(wrap('one\n\ntwo', 10)).toEqual(['one', '', 'two']);
  });
});
