import { describe, expect, it } from 'vitest';

import { type TextLine } from '../../types/Text';
import { createTestEngine, readTestFile } from '../testing/createTestEngine';
import { searchLines } from './searchLines';

describe('searchLines', () => {
  /** With letters of 10 points. */
  const toLines = (...texts: string[]): TextLine[] =>
    texts.map((text, line) => ({
      angle: 0,
      height: 12,
      id: line * 100,
      letters: Array.from(text, (letter, index) => ({
        charIndex: line * 100 + index,
        end: (index + 1) * 10,
        start: index * 10,
        text: letter,
      })),
      separator: '\n',
      width: text.length * 10,
      x: 5,
      y: line * 20,
    }));

  /** The line, the first letter and the number of letters of each frame. */
  const search = (lines: TextLine[], query: string) =>
    searchLines(lines, query).map((frames) =>
      frames.map(({ width, x, y }) => [y / 20, (x - 5) / 10, width / 10]),
    );

  it('ignores the case and the accents', () => {
    const lines = toLines('Un été à la mer', 'ETE');

    expect(search(lines, 'ete')).toEqual([[[0, 3, 3]], [[1, 0, 3]]]);
    expect(search(lines, 'Été')).toEqual([[[0, 3, 3]], [[1, 0, 3]]]);
  });

  it('finds what goes on over several lines', () => {
    expect(
      search(toLines('one two ', 'three', 'four'), 'two  three f'),
    ).toEqual([
      [
        [0, 4, 4],
        [1, 0, 5],
        [2, 0, 1],
      ],
    ]);
  });

  it('finds the words cut at the end of a line', () => {
    const lines = toLines('an exam-', 'ple of well-', 'Known');

    expect(search(lines, 'example')).toEqual([
      [
        [0, 3, 5],
        [1, 0, 3],
      ],
    ]);
    expect(search(lines, 'wellknown')).toEqual([]);
  });

  it('finds a part of a ligature', () => {
    expect(search(toLines('of\uFB01ce'), 'fic')).toEqual([[[0, 2, 2]]]);
  });

  it('finds nothing for an empty query', () => {
    expect(search(toLines('one two'), '  ')).toEqual([]);
  });

  it('searches the document', async () => {
    const { methods } = await createTestEngine();
    methods.openFile(await readTestFile('rotated-cropped.pdf'));
    const pageIds: number[] = [];
    let index: number | undefined = 2;

    // It stops before the end when it takes long
    while (index !== undefined) {
      const { matches, nextIndex } = methods.searchText('Left', index);
      pageIds.push(...matches.map(({ pageId }) => pageId));
      index = nextIndex;
    }
    expect(pageIds).toEqual([2, 2, 3, 3]);
  });
});
