import { describe, expect, it } from 'vitest';

import { createTestEngine } from '../../../testing/createTestEngine';
import { createStream, createTestFile } from '../../../testing/createTestFile';

describe('findParagraph', () => {
  /** Lines of text at some places, all in the same font. */
  const createPage = (lines: [x: number, y: number, text: string][]) =>
    createTestFile([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents 4 0 R
        /Resources << /Font << /F1 5 0 R >> >> >>`,
      createStream(
        '',
        lines
          .map(([x, y, text]) => `BT /F1 10 Tf ${x} ${y} Td (${text}) Tj ET`)
          .join('\n'),
      ),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ]);

  /** The lines that are typed together with the one that has a text. */
  const getParagraph = async (
    lines: [x: number, y: number, text: string][],
    text: string,
  ) => {
    const { methods } = await createTestEngine();
    methods.openFile(createPage(lines));
    const getText = ({ letters }: { letters: { text: string }[] }) =>
      letters.map((letter) => letter.text).join('');
    const line = methods
      .getTextLines(0)
      .find((other) => getText(other).includes(text))!;
    const edit = await methods.startTextEdit(0, line.id);

    methods.finishTextEdit();
    return edit.lines.map((other) => getText(other).trimEnd());
  };

  const FIRST = 'The path is flat, apart from a short climb to the';
  const SECOND = 'chapel, where the whole valley can be seen on a';
  const LAST = 'clear day.';

  it('takes the lines around, without the title nor the next paragraph', async () => {
    const lines: [number, number, string][] = [
      [20, 340, 'The walk'],
      [20, 320, FIRST],
      [20, 308, SECOND],
      [20, 296, LAST],
      [20, 274, 'We stop for lunch on the beach of the old cove.'],
    ];

    expect(await getParagraph(lines, 'chapel')).toEqual([FIRST, SECOND, LAST]);
    expect(await getParagraph(lines, 'The walk')).toEqual(['The walk']);
    expect(await getParagraph(lines, 'We stop')).toEqual([
      'We stop for lunch on the beach of the old cove.',
    ]);
  });

  it('leaves alone the items of a list and the rows of a table', async () => {
    const list: [number, number, string][] = [
      [20, 320, '1. Shoes that can get wet'],
      [20, 308, '2. A hat, and something against the rain'],
      [20, 296, '3. One litre of water'],
    ];
    const table: [number, number, string][] = [
      [20, 320, '9:00'],
      [120, 320, 'Old pier'],
      [20, 308, '10:15'],
      [120, 308, 'Chapel'],
      [20, 296, '11:40'],
      [120, 296, 'Reserve gate'],
    ];

    expect(await getParagraph(list, 'A hat')).toHaveLength(1);
    expect(await getParagraph(table, 'Chapel')).toHaveLength(1);
  });
});
