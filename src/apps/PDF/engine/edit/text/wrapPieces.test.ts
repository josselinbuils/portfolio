import { describe, expect, it } from 'vitest';

import { type FontHandle, type PageObjectHandle } from '../../core/handles';
import { joinRows } from './helpers/joinRows';
import { type Piece } from './layoutLine';
import { type Look, type Unit } from './readLine';
import { wrapPieces, type Wrapping } from './wrapPieces';

describe('wrapPieces', () => {
  const LETTER = 5;
  const SPACE = 5;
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

  /** Lines whose letters have all the same width. */
  const setup = (texts: string[], options: Partial<Wrapping> = {}) => {
    const rows = joinRows(
      texts.map((text) => {
        const units: Unit[] = [];
        let start = 0;

        for (const letter of text) {
          units.push({ glyphs: [], letters: [letter], start, width: LETTER });
          start += LETTER;
        }
        return units;
      }),
      SPACE,
      '',
    );
    const wrapping: Wrapping = {
      alignment: 'left',
      end: Math.max(...texts.map(({ length }) => length)) * LETTER,
      hasMarker: false,
      isSameSize: true,
      rows,
      spaceWidth: SPACE,
      start: 0,
      ...options,
    };
    const own = rows.flatMap(({ units }) =>
      units.map((unit): Piece => ({ type: 'kept', unit })),
    );
    const type = (text: string) =>
      Array.from(text, (letter): Piece => ({
        letter,
        look,
        type: 'typed',
        width: LETTER,
      }));

    return {
      own,
      type,
      wrap: (pieces: Piece[]) =>
        wrapPieces(pieces, wrapping).map((row) => ({
          ...row,
          text: row.pieces
            .map((piece) =>
              piece.type === 'typed'
                ? piece.letter
                : piece.unit.letters.join('') || '-',
            )
            .join('')
            .trimEnd(),
        })),
    };
  };
  const getTexts = (rows: { text: string }[]) => rows.map(({ text }) => text);

  it('leaves the lines of the file as they are, even if they are short', () => {
    const { own, wrap } = setup(['aa bb', 'cc dd ee ff', 'gg']);

    expect(getTexts(wrap(own))).toEqual(['aa bb', 'cc dd ee ff', 'gg']);
  });

  it('pushes the words that no longer fit, and stops at the first line that does not change', () => {
    const { own, type, wrap } = setup(['aa bb cc', 'dd ee', 'ff gg hh', 'ii']);

    expect(getTexts(wrap(own.toSpliced(2, 0, ...type('aaa'))))).toEqual([
      'aaaaa bb',
      'cc dd ee',
      'ff gg hh',
      'ii',
    ]);
  });

  it('brings the words back when there is room again', () => {
    const { own, wrap } = setup(['aa bb cc', 'dd ee', 'ff gg']);

    expect(getTexts(wrap(own.toSpliced(0, 3)))).toEqual([
      'bb cc dd',
      'ee ff gg',
    ]);
  });

  it('joins a word cut by a hyphen when it no longer ends a line', () => {
    const { own, type, wrap } = setup(['aa bbb-', 'bb cc', 'dd']);

    expect(getTexts(wrap(own))).toEqual(['aa bbb-', 'bb cc', 'dd']);
    expect(getTexts(wrap(own.toSpliced(2, 0, ...type('aa'))))).toEqual([
      'aaaa',
      'bbbbb',
      'cc dd',
    ]);
  });

  it('takes the justified lines to the edge, but for the last one', () => {
    const { own, type, wrap } = setup(['aa bb cc dd', 'ee ff gg hh', 'ii'], {
      alignment: 'justify',
    });
    const [first, second, last] = wrap(own.toSpliced(2, 0, ...type('aa')));
    const getEnd = ({ starts, text }: { starts: number[]; text: string }) =>
      starts[text.length - 1] + LETTER;

    expect(first.text).toBe('aaaa bb cc');
    expect(getEnd(first)).toBeCloseTo(55);
    expect(second.text).toBe('dd ee ff gg');
    expect(getEnd(second)).toBeCloseTo(55);
    expect(last.text).toBe('hh ii');
    expect(last.starts[3]).toBe(15);
  });

  it('keeps the side of the text', () => {
    const texts = ['aa bb cc', 'dd ee', 'ff'];

    for (const [alignment, start] of [
      ['center', 7.5],
      ['right', 15],
    ] as const) {
      const { own, wrap } = setup(texts, { alignment });

      expect(wrap(own.slice(0, -3)).at(-1)?.starts[0]).toBe(start);
    }
  });

  it('ends the lines where it is asked', () => {
    const { own, type, wrap } = setup(['aa bb', 'cc dd', 'ee'], {
      rowEnds: [13, 19].map((offset) => ({ isLost: false, offset })),
    });

    expect(getTexts(wrap(own.toSpliced(5, 0, ...type(' xxxxxx'))))).toEqual([
      'aa bb xxxxxx',
      'cc dd',
      'ee',
    ]);
  });
});
