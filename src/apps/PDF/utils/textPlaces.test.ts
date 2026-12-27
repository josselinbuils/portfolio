import { describe, expect, it } from 'vitest';

import { type TextLine } from '../types/Text';
import {
  getCaretFrame,
  getLineRange,
  getLinesText,
  getNearestLetterIndex,
  getNearestOffset,
  getNearestPlace,
  getRangeFrames,
  getRangeText,
  toLetterIndex,
  toTextOffset,
  toTextPlace,
} from './textPlaces';

describe('textPlaces', () => {
  /** Letters 10 points wide, upright and 20 points high by default. */
  const createLine = (
    texts: string[],
    changes: Partial<TextLine> = {},
  ): TextLine => ({
    angle: 0,
    height: 20,
    id: 0,
    letters: texts.map((text, index) => ({
      charIndex: index,
      end: (index + 1) * 10,
      start: index * 10,
      text,
    })),
    separator: '\n',
    width: texts.length * 10,
    x: 100,
    y: 50,
    ...changes,
  });
  const FIRST = createLine(['a', 'b', 'c']);
  const SECOND = createLine(['d', 'ffi', 'e'], { separator: '\t', y: 80 });
  const FROM_RIGHT: TextLine = {
    ...FIRST,
    letters: FIRST.letters.map((letter, index) => ({
      ...letter,
      end: 30 - index * 10,
      start: 20 - index * 10,
    })),
  };

  it('puts the caret between the letters', () => {
    expect(getCaretFrame([FIRST], 0)).toMatchObject({
      width: 0,
      x: 100,
      y: 50,
    });
    expect(getCaretFrame([FIRST], 3)).toMatchObject({
      width: 0,
      x: 130,
      y: 50,
    });
  });

  it('starts on the right of a line written from right to left', () => {
    expect(getCaretFrame([FROM_RIGHT], 0).x).toBe(130);
    expect(getCaretFrame([FROM_RIGHT], 3).x).toBe(100);
    expect(getNearestLetterIndex(FROM_RIGHT, { x: 121, y: 60 })).toBe(1);
  });

  it('follows a line that is turned', () => {
    const line = createLine(['a', 'b'], { angle: 90 });

    expect(getCaretFrame([line], 1).x).toBeCloseTo(100);
    expect(getCaretFrame([line], 1).y).toBeCloseTo(60);
    expect(getNearestLetterIndex(line, { x: 90, y: 69 })).toBe(2);
  });

  it('accepts a line without letters', () => {
    expect(getCaretFrame([createLine([])], 0)).toMatchObject({ x: 100, y: 50 });
  });

  it('finds the nearest line, then the nearest letter', () => {
    expect(getNearestPlace([FIRST, SECOND], { x: 500, y: 88 })).toEqual({
      letterIndex: 3,
      lineIndex: 1,
    });
    expect(getNearestPlace([], { x: 0, y: 0 })).toBeUndefined();
  });

  it('counts the characters up to a place in several lines', () => {
    const lines = [FIRST, createLine([], { y: 65 }), SECOND];

    expect(getNearestOffset(lines, { x: 500, y: 88 })).toBe(10);
    expect(getNearestOffset(lines, { x: 100, y: 88 })).toBe(5);
    expect(toTextPlace(lines, 4)).toEqual({ letterIndex: 0, lineIndex: 1 });
    expect(toTextPlace(lines, 9)).toEqual({ letterIndex: 2, lineIndex: 2 });
    expect(getCaretFrame(lines, 9)).toMatchObject({ x: 120, y: 80 });
  });

  it('gives the text and the frames between two places, in any order', () => {
    const from = { letterIndex: 2, lineIndex: 1 };
    const to = { letterIndex: 1, lineIndex: 0 };

    expect(getRangeText([FIRST, SECOND], from, to)).toBe('bc\ndffi');
    expect(getRangeFrames([FIRST, SECOND], from, to)).toMatchObject([
      { width: 20, x: 110, y: 50 },
      { width: 20, x: 100, y: 80 },
    ]);
  });

  it('counts the letters that are several characters in the text', () => {
    expect(toTextOffset(SECOND, 2)).toBe(4);
    expect(
      [0, 1, 3, 4, 5].map((offset) => toLetterIndex(SECOND, offset)),
    ).toEqual([0, 1, 1, 2, 3]);
  });

  it('counts the characters of a paragraph, whose lines are not separated', () => {
    const lines = [
      createLine(['a', 'b', ' '], { separator: '' }),
      createLine(['c', '-'], { separator: '' }),
      createLine(['d'], { y: 80 }),
    ];

    expect(getLinesText(lines)).toBe('ab c-d');
    expect(getLineRange(lines, 0)).toEqual({ end: 2, start: 0 });
    expect(getLineRange(lines, 1)).toEqual({ end: 5, start: 3 });
    expect(toTextPlace(lines, 2)).toEqual({ letterIndex: 2, lineIndex: 0 });
    expect(toTextPlace(lines, 3)).toEqual({ letterIndex: 0, lineIndex: 1 });
  });
});
