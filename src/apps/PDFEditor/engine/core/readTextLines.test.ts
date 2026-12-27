import { describe, expect, it } from 'vitest';

import { type TextLine } from '../../types/Text';
import { createTestEngine, readTestFile } from '../testing/createTestEngine';

describe('readTextLines', () => {
  const readLines = async (file: string, pageId = 0): Promise<TextLine[]> => {
    const { methods } = await createTestEngine();
    methods.openFile(await readTestFile(file));
    return methods.getTextLines(pageId);
  };
  const getText = ({ letters }: TextLine) =>
    letters.map(({ text }) => text).join('');

  it('reads the lines of a paragraph', async () => {
    const lines = await readLines('plain-text.pdf');

    expect(lines).toHaveLength(7);
    expect(getText(lines[0])).toBe(
      'Lorem ipsum dolor sit amet, consetetur sadipscing elitr, sed diam nonumy eirmod tempor ',
    );
    expect(lines[0].id).toBe(0);
  });

  it('joins the letters of a file that has an object for each of them', async () => {
    const lines = await readLines('google-docs.pdf');

    expect(lines.slice(0, 3).map(getText)).toEqual([
      'Example document',
      'Beautiful is better than ugly.',
      'Explicit is better than implicit.',
    ]);
  });

  it('separates the cells of a table', async () => {
    const lines = await readLines('google-docs.pdf');
    const index = lines.findIndex((line) => getText(line) === 'Continent');

    expect(
      lines
        .slice(index, index + 3)
        .map((line) => getText(line) + line.separator),
    ).toEqual(['Continent\t', 'Asia\t', 'Europe\n']);
  });

  it('gives the place of each letter along the line', async () => {
    const [{ letters, width }] = await readLines('google-docs.pdf');

    expect(letters[0].start).toBe(0);
    expect(letters.at(-1)?.end).toBe(width);
    letters.slice(1).forEach(({ end, start }, index) => {
      expect(end).toBeGreaterThan(start);
      expect(start).toBeCloseTo(letters[index].end, 0);
    });
  });

  // The text starts where another reader, poppler, puts it
  it.each([
    { angle: 0, pageId: 0, x: 18, y: 17.5 },
    { angle: 90, pageId: 1, x: 364.9, y: 13.5 },
    { angle: 180, pageId: 2, x: 335.5, y: 283.8 },
    { angle: -90, pageId: 3, x: 19, y: 335.5 },
  ])(
    'places the text of a cropped page turned by $angle degrees',
    async ({ angle, pageId, x, y }) => {
      const lines = await readLines('rotated-cropped.pdf', pageId);
      const line = lines.find((item) => getText(item) === 'top left');

      expect(line?.angle).toBeCloseTo(angle);
      expect(line?.x).toBeCloseTo(x, 1);
      expect(line?.y).toBeCloseTo(y, 1);
    },
  );

  it('ignores the text that the page does not show', async () => {
    const lines = await readLines('rotated-cropped.pdf');

    expect(lines.map(getText)).toEqual([
      'top left',
      'top right',
      'bottom left',
      'bottom right',
    ]);
  });
});
