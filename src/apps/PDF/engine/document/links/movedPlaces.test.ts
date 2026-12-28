import { describe, expect, it } from 'vitest';

import { createTestEngine } from '../../testing/createTestEngine';
import { createStream, createTestFile } from '../../testing/createTestFile';

describe('movedPlaces', () => {
  const SPACING = 12;
  const LINES = [
    [340, 'The path is flat, apart from a short climb to the'],
    [328, 'chapel, where the whole valley can be seen on a'],
    [316, 'clear day.'],
    [280, 'The beach'],
    [264, 'We stop for lunch on the beach of the old cove.'],
  ] as const;

  /** The outline leads to the first line, then to the beach in each way that a file can write it. */
  const createPage = () =>
    createTestFile([
      `<< /Type /Catalog /Pages 2 0 R /Outlines 6 0 R /OpenAction 12 0 R
        /Names << /Dests << /Names [(beach) << /D [3 0 R /XYZ 20 290 null] >>] >> >>
        /Dests << /Old [3 0 R /FitR 20 200 100 290] >> >>`,
      '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 500 400] /Contents 4 0 R
        /Resources << /Font << /F1 5 0 R >> >>
        /Annots [<< /Type /Annot /Subtype /Link /Rect [300 300 400 320] /Dest (beach) >>] >>`,
      createStream(
        '',
        LINES.map(
          ([y, text]) => `BT /F1 10 Tf 20 ${y} Td (${text}) Tj ET`,
        ).join('\n'),
      ),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Outlines /First 7 0 R /Last 11 0 R /Count 5 >>',
      '<< /Title (Path) /Parent 6 0 R /Next 8 0 R /Dest [3 0 R /XYZ 20 350 0] >>',
      '<< /Title (Shared) /Parent 6 0 R /Prev 7 0 R /Next 9 0 R /Dest 12 0 R >>',
      '<< /Title (Action) /Parent 6 0 R /Prev 8 0 R /Next 10 0 R /A << /S /GoTo /D [3 0 R /FitH 290] >> >>',
      '<< /Title (Name) /Parent 6 0 R /Prev 9 0 R /Next 11 0 R /Dest (beach) >>',
      '<< /Title (Old name) /Parent 6 0 R /Prev 10 0 R /Dest /Old >>',
      '[3 0 R /XYZ 20 290 null]',
    ]);

  it('takes the links and the outline to what went down, in the file too', async () => {
    const { methods } = await createTestEngine();
    methods.openFile(createPage());
    const getPlaces = () =>
      [...methods.getOutline(), ...methods.getLinks(0)].map(({ target }) =>
        target?.type === 'page' ? target.y : undefined,
      );
    const places = [50, 110, 110, 110, 110, 110];
    const movedPlaces = places.map((y, index) =>
      index === 0 ? y : y + 2 * SPACING,
    );
    const [line] = methods.getTextLines(0);

    expect(getPlaces()).toEqual(places);
    await methods.startTextEdit(0, line.id);
    const text = LINES.slice(0, 3)
      .map(([, row]) => row)
      .join(' ');
    const { lines } = await methods.updateTextEdit({
      text: `${text} ${LINES[4][1]} ${LINES[4][1]}`,
    });
    methods.finishTextEdit();
    expect(lines).toHaveLength(5);
    expect(getPlaces()).toEqual(movedPlaces);
    methods.undo();
    expect(getPlaces()).toEqual(places);
    methods.redo();
    expect(getPlaces()).toEqual(movedPlaces);

    const { file } = await methods.saveFile();
    // Saving again does not move them twice
    const { file: secondFile } = await methods.saveFile();

    for (const saved of [file, secondFile]) {
      const bytes = new Uint8Array(await saved.arrayBuffer());

      methods.openFile(bytes);
      expect(getPlaces()).toEqual(movedPlaces);
    }
  });
});
