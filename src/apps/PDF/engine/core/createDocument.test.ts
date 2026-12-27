import { describe, expect, it } from 'vitest';

import { createTestEngine } from '../testing/createTestEngine';
import { createStream, createTestFile } from '../testing/createTestFile';

describe('createDocument', () => {
  it('leaves the accents of the next file to open', async () => {
    const { methods } = await createTestEngine();
    const file = createTestFile([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 400] >>',
      `<< /Type /Page /Parent 2 0 R /Contents 4 0 R
        /Resources << /Font << /F1 5 0 R >> >> >>`,
      createStream('', 'BT /F1 20 Tf 50 350 Td (c\\231t\\216 s\\236r) Tj ET'),
      `<< /Type /Font /Subtype /TrueType /BaseFont /Helvetica
        /Encoding /MacRomanEncoding >>`,
    ]);
    const readText = () =>
      methods
        .getTextLines(0)[0]
        .letters.map(({ text }) => text)
        .join('');

    methods.openFile(createTestFile());
    // Each of them needs documents of its own
    methods.duplicatePages([0]);
    await methods.startTextEdit(0, methods.getTextLines(0)[0].id);
    await methods.updateTextEdit({ text: 'Première' });
    methods.finishTextEdit();

    methods.openFile(file);
    expect(readText()).toBe('côté sûr');
  });
});
