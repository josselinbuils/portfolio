import { describe, expect, it } from 'vitest';

import { createTestEngine } from '../../../testing/createTestEngine';
import { createStream, createTestFile } from '../../../testing/createTestFile';

describe('findSingleLine', () => {
  const PARAGRAPH = [
    'The path is flat, apart from a short climb to the',
    'chapel, where the whole valley can be seen on a',
    'clear day.',
  ];

  const write = (x: number, y: number, text: string, size = 10) =>
    `BT /F1 ${size} Tf ${x} ${y} Td (${text}) Tj ET`;

  /** How many lines a text takes, once it is typed again and again on a page that also has a paragraph. */
  const countLines = async (text: string, content: string) => {
    const { methods } = await createTestEngine();
    methods.openFile(
      createTestFile([
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 400] /Contents 4 0 R
          /Resources << /Font << /F1 5 0 R >> >> >>`,
        createStream(
          '',
          `${PARAGRAPH.map((line, index) => write(20, 300 - 12 * index, line)).join('\n')}
          ${content}`,
        ),
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      ]),
    );
    const line = methods.getTextLines(0).find(({ letters }) =>
      letters
        .map((letter) => letter.text)
        .join('')
        .includes(text),
    )!;

    await methods.startTextEdit(0, line.id);
    const edit = await methods.updateTextEdit({
      text: `${text} `.repeat(Math.ceil(60 / text.length)),
    });
    return edit.lines.length;
  };

  it.each([
    [
      'a line of the column',
      'Bring some water.',
      write(20, 240, 'Bring some water.'),
    ],
    [
      'an item of a list',
      '1. Bring some water',
      write(30, 240, '1. Bring some water'),
    ],
    ['a title', 'Our walks', write(20, 325, 'Our walks', 14)],
  ])('wraps %s', async (_, text, content) => {
    expect(await countLines(text, content)).toBeGreaterThan(1);
  });

  it.each([
    ['a centered title', 'Our walks', write(98, 325, 'Our walks', 14)],
    [
      'a cell or a label',
      'Water',
      `${write(20, 240, 'Water')} ${write(120, 240, 'Two liters')}`,
    ],
    ['the number of a page', '12', write(20, 240, '12')],
    [
      'a cell with another one far on its right',
      'Bring some water',
      `${write(20, 240, 'Bring some water')} ${write(420, 240, '12.50')}`,
    ],
    [
      'a sentence that goes on under it',
      'Bring some water',
      `${write(20, 240, 'Bring some water')} ${write(20, 228, 'and a hat')}`,
    ],
    [
      'a line in a frame that has no room for another one',
      'Bring some water',
      `15 232 220 22 re S ${write(20, 240, 'Bring some water')}`,
    ],
    [
      'the header of a page',
      'A guide of the reserve',
      write(20, 340, 'A guide of the reserve'),
    ],
    [
      'the label of a box to tick',
      'Bring some water',
      `4 240 8 8 re S ${write(20, 240, 'Bring some water')}`,
    ],
    ['a line out of the column', 'Bring water', write(300, 240, 'Bring water')],
    [
      'a line with nothing that can go down',
      'Bring water',
      write(20, 12, 'Bring water'),
    ],
  ])('leaves %s go on to the right', async (_, text, content) => {
    expect(await countLines(text, content)).toBe(1);
  });
});
