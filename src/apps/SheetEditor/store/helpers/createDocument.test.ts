import { describe, expect, it } from 'vitest';

import { createDocument } from './createDocument';
import { getFileText } from './getFileText';

describe('createDocument', () => {
  /** Values of the first column of a text file, then what a save writes for them. */
  async function readColumn(...lines: string[]) {
    const { separator, workbook } = await createDocument(
      new TextEncoder().encode(lines.join('\n')),
      'file.csv',
    );
    const cells = workbook.sheets[0].rows
      .values()
      .map((row) => row.cells.get(0));

    return [...cells].map((cell) => ({
      text: getFileText(
        cell?.value,
        workbook.styles[cell?.styleIndex ?? 0].format,
        separator,
      ),
      value: cell?.value,
    }));
  }

  it('writes back what it has read', async () => {
    const values = {
      '-7': -7,
      '3.141592653589793': Math.PI,
      '5%': 0.05,
      '007': '007',
      '12.50': 12.5,
      '123456789012': 123_456_789_012,
      '123456789012.123456789': '123456789012.123456789',
      '12/26/2024': 45_652,
      '3017620422003': 3_017_620_422_003,
      '123456789012345': 123_456_789_012_345,
      '1234567890123456': '1234567890123456',
      text: 'text',
    };
    const texts = Object.keys(values);

    expect(await readColumn(...texts)).toEqual(
      texts.map((text) => ({
        text,
        value: values[text as keyof typeof values],
      })),
    );
  });
});
