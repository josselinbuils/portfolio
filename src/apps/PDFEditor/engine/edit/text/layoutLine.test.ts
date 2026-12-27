import { describe, expect, it } from 'vitest';

import { type FontHandle, type PageObjectHandle } from '../../core/handles';
import { layoutLine, type Piece } from './layoutLine';
import { type Look, type Unit } from './readLine';

describe('layoutLine', () => {
  const HEIGHT = 10;
  const SPACE = 3;
  const look: Look = {
    fallbackScale: { x: 1, y: 1 },
    font: 0 as FontHandle,
    glyphCount: 0,
    matrix: [1, 0, 0, 1, 0, 0],
    object: 0 as PageObjectHandle,
    scale: 1,
    size: 10,
    spacing: 0,
    start: 0,
  };

  const createUnit = (letter: string, start: number, width: number): Unit => ({
    glyphs: [],
    letters: [letter],
    start,
    width,
  });
  const keep = (unit: Unit): Piece => ({ type: 'kept', unit });
  const type = (letter: string, width: number): Piece => ({
    letter,
    look,
    type: 'typed',
    width,
  });

  // The c is closer to the b than its width
  const [a, b, c] = [
    createUnit('a', 0, 5),
    createUnit('b', 5, 5),
    createUnit('c', 9, 5),
  ];

  it('keeps the kerning of the letters that stay together', () => {
    expect(
      layoutLine(
        [a, b, c],
        [keep(a), type('x', 4), keep(b), keep(c)],
        HEIGHT,
        SPACE,
      ),
    ).toEqual([0, 5, 9, 13]);
  });

  it('closes the gap of a removed letter', () => {
    expect(layoutLine([a, b, c], [keep(a), keep(c)], HEIGHT, SPACE)).toEqual([
      0, 5,
    ]);
  });

  it('only moves the next column when there is no room left', () => {
    const cell = createUnit('d', 40, 5);
    const pieces = (width: number) => [keep(a), type('x', width), keep(cell)];

    expect(layoutLine([a, cell], pieces(10), HEIGHT, SPACE)).toEqual([
      0, 5, 40,
    ]);
    expect(layoutLine([a, cell], pieces(50), HEIGHT, SPACE)).toEqual([
      0,
      5,
      55 + SPACE,
    ]);
  });
});
