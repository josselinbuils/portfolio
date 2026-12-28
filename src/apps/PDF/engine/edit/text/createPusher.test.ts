import { describe, expect, it } from 'vitest';

import { type Box } from '../../../types/Geometry';
import { type TextLine } from '../../../types/Text';
import { drawPage } from '../../core/drawPage';
import { createTestEngine } from '../../testing/createTestEngine';
import { createStream, createTestFile } from '../../testing/createTestFile';
import { comparePictures } from '../content/comparePictures';
import { type TextStart } from './createTextEditor';

describe('createPusher', () => {
  const SPACING = 12;
  const PARAGRAPH = [
    'The path is flat, apart from a short climb to the',
    'chapel, where the whole valley can be seen on a',
    'clear day.',
  ];
  const NEXT = 'We stop for lunch on the beach of the old cove.';
  const BESIDE = [
    'Dogs are welcome when they are',
    'on a leash, all along the reserve,',
    'where the birds make their nests',
    'on the ground from March to the',
    'end of July. Bring some water, as',
    'the only tap is at the car park.',
  ];
  const ADDED = 'and a little further the lake, the forest and the ruins ';

  const write = (x: number, y: number, lines: string[]) =>
    lines
      .map(
        (line, index) =>
          `BT /F1 10 Tf ${x} ${y - index * SPACING} Td (${line}) Tj ET`,
      )
      .join('\n');

  /** Of 500 by 400 points, the paragraph on the left with what goes with the next one: a link, a picture cut by a frame, a note and a field. */
  const createPage = (more = '', { isTurned = false } = {}) =>
    createTestFile([
      '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [6 0 R] /DA (/F1 10 Tf 0 g) /DR << /Font << /F1 5 0 R >> >> >> >>',
      '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
      `<< /Type /Page /Parent 2 0 R /Contents 4 0 R
        ${isTurned ? '/MediaBox [0 0 400 500] /Rotate 90' : '/MediaBox [0 0 500 400]'}
        /Resources << /Font << /F1 5 0 R >> >> ${isTurned ? '' : '/Annots [6 0 R 7 0 R 8 0 R 9 0 R]'} >>`,
      createStream(
        '',
        `${isTurned ? '0 1 -1 0 400 0 cm' : ''} 1 1 0.9 rg 0 0 500 400 re f 0 g
        ${write(20, 340, PARAGRAPH)}
        ${write(20, 296, [NEXT])}
        q 20 200 40 40 re W n 1 0 0 rg 10 190 100 100 re f Q
        ${write(290, 340, BESIDE)}
        ${write(20, 30, ['The walks of the reserve'])}
        ${more}`,
      ),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Annot /Subtype /Widget /F 4 /Rect [20 160 120 180] /FT /Tx /T (name) /V () >>',
      `<< /Type /Annot /Subtype /Link /Rect [20 293 80 305] /Border [0 0 0]
        /A << /S /URI /URI (https://example.com/) >> >>`,
      `<< /Type /Annot /Subtype /Link /Rect [290 293 350 305] /Border [0 0 0]
        /A << /S /URI /URI (https://example.com/) >> >>`,
      `<< /Type /Annot /Subtype /Highlight /F 4 /C [1 1 0] /Rect [100 293 140 305]
        /QuadPoints [100 305 140 305 100 293 140 293] >>`,
    ]);

  const getText = ({ letters }: TextLine) =>
    letters.map(({ text }) => text).join('');

  const setup = async (page = createPage()) => {
    const { engine, methods } = await createTestEngine();

    methods.openFile(page);
    return {
      draw: () => drawPage(engine.pdfium, engine.document.getPage(0), 1),
      /** From the top of the page, without what the paragraph itself has. */
      getPlaces: () => {
        const round = ({ y }: Box) => Math.round(y);
        const lines = methods.getTextLines(0);
        const getLineY = (text: string) =>
          round(lines.find((line) => getText(line).includes(text))!);

        return {
          annotations: methods.getAnnotations(0).map(({ box }) => round(box)),
          beside: BESIDE.map(getLineY),
          fields: methods.getFields(0).map(({ box }) => round(box)),
          footer: getLineY('The walks'),
          links: methods.getLinks(0).map(({ box }) => round(box)),
          next: getLineY('We stop'),
        };
      },
      methods,
      reopen: async () => {
        const { file } = await methods.saveFile();
        methods.openFile(new Uint8Array(await file.arrayBuffer()));
      },
      start: async (options?: TextStart, part = 'chapel') => {
        const line = methods
          .getTextLines(0)
          .find((other) => getText(other).includes(part))!;
        const { lines } = await methods.startTextEdit(0, line.id, options);
        const text = lines.map(getText).join('');

        /** Types a text that makes the paragraph longer by about as many lines. */
        return (count: number) =>
          methods.updateTextEdit({
            text: text.replace('clear', `${ADDED.repeat(count)}clear`),
          });
      },
    };
  };

  it('moves what is under a paragraph with its lines, and nothing else', async () => {
    const { draw, getPlaces, methods, reopen, start } = await setup();
    const before = draw();
    const places = getPlaces();
    const type = await start();
    const push = (shift: number) => ({
      ...places,
      annotations: places.annotations.map((y) => y + shift),
      fields: places.fields.map((y) => y + shift),
      links: [places.links[0] + shift, places.links[1]],
      next: places.next + shift,
    });

    const edit = await type(2);
    expect(edit.lines).toHaveLength(5);
    expect(edit.notice).toBeUndefined();
    expect(getPlaces()).toEqual(push(2 * SPACING));

    await type(1);
    expect(getPlaces()).toEqual(push(SPACING));
    await type(0);
    expect(comparePictures(before, draw())).toBe(0);

    await type(2);
    const after = draw();
    methods.finishTextEdit();
    methods.undo();
    expect(getPlaces()).toEqual(places);
    expect(comparePictures(before, draw())).toBe(0);
    methods.redo();
    expect(getPlaces()).toEqual(push(2 * SPACING));
    expect(comparePictures(after, draw())).toBe(0);

    await reopen();
    expect(getPlaces()).toEqual(push(2 * SPACING));
    expect(comparePictures(after, draw())).toBe(0);
  });

  it('moves it down as the page is shown', async () => {
    const { getPlaces, start } = await setup(
      createPage('', { isTurned: true }),
    );
    const places = getPlaces();
    const type = await start();

    await type(1);
    expect(getPlaces()).toEqual({ ...places, next: places.next + SPACING });
  });

  it('keeps what follows on the page, and tells when there is no room left', async () => {
    const { getPlaces, start } = await setup(
      createPage(write(20, 130, [NEXT, NEXT, NEXT, NEXT, NEXT, NEXT])),
    );
    const places = getPlaces();
    const type = await start();

    const edit = await type(6);
    expect(edit.notice).toMatch(/^There is no room left/);
    const { footer, next } = getPlaces();
    expect(footer).toBe(places.footer);
    expect((next - places.next) % SPACING).toBe(0);
    expect(next).toBeGreaterThan(places.next);
  });

  it('wraps a line alone at the edge of its column, with what is under it', async () => {
    const { draw, getPlaces, methods, start } = await setup();
    const before = draw();
    const places = getPlaces();
    const type = await start({}, 'We stop');
    const text = `${NEXT} `;

    // As a line that goes on to the right while it fits
    expect((await type(0)).lines).toHaveLength(1);
    const edit = await methods.updateTextEdit({ text: text.repeat(3) });
    expect(edit.lines.map(({ width }) => width < 260)).toEqual([
      true,
      true,
      true,
    ]);
    expect(edit.notice).toBeUndefined();
    expect(getPlaces()).toMatchObject({
      beside: places.beside,
      fields: places.fields.map((y) => y + 2 * SPACING),
      footer: places.footer,
      next: places.next,
    });
    methods.finishTextEdit();
    methods.undo();
    expect(comparePictures(before, draw())).toBe(0);
  });

  it('moves what is under an added text once the blank under it is full', async () => {
    const { draw, getPlaces, methods, reopen } = await setup();
    const before = draw();
    const places = getPlaces();
    const type = (count: number) =>
      methods.updateTextEdit({ text: Array(count).fill('A note').join('\n') });
    const style = {
      color: '#000000',
      font: 'sans',
      isBold: false,
      isItalic: false,
      size: 10,
    } as const;

    await methods.startNewText(0, { x: 20, y: 112 }, style);
    await type(1);
    expect(getPlaces()).toEqual(places);
    await type(3);
    expect(getPlaces()).toEqual(places);
    const edit = await type(6);
    const shift = getPlaces().fields[0] - places.fields[0];

    expect(edit.notice).toBeUndefined();
    expect(shift).toBeGreaterThan(SPACING);
    expect(shift).toBeLessThan(4 * SPACING);
    expect(getPlaces()).toEqual({
      ...places,
      fields: places.fields.map((y) => y + shift),
    });
    methods.finishTextEdit();

    // The lines that it has when the typing starts have their place
    const line = methods
      .getTextLines(0)
      .find((other) => getText(other).includes('A note'))!;
    await methods.startTextEdit(0, line.id);
    await type(7);
    expect(getPlaces().fields[0] - places.fields[0]).toBe(shift + SPACING);
    methods.finishTextEdit();
    const after = draw();
    await reopen();
    expect(comparePictures(after, draw())).toBe(0);
    expect(comparePictures(before, after)).toBeGreaterThan(0);
  });

  it('moves nothing under a text that is added over another one', async () => {
    const { getPlaces, methods } = await setup();
    const places = getPlaces();

    await methods.startNewText(
      0,
      { x: 40, y: 98 },
      {
        color: '#000000',
        font: 'sans',
        isBold: false,
        isItalic: false,
        size: 10,
      },
    );
    const edit = await methods.updateTextEdit({ text: 'A\nB\nC\nD\nE\nF' });
    expect(edit.notice).toBeUndefined();
    expect(getPlaces()).toEqual(places);
  });

  it('moves nothing when the page is not simple, or when it has to stay', async () => {
    // Two paragraphs beside a picture, and one under it
    const isolated = await setup(
      createPage(
        `0 0 1 rg 245 280 40 50 re f 0 g
        ${write(20, 140, [`${NEXT} Dogs are welcome.`])}`,
      ),
    );
    const places = isolated.getPlaces();
    const type = await isolated.start();

    expect((await type(2)).notice).toMatch(/^The paragraph has more lines/);
    expect(isolated.getPlaces()).toEqual(places);

    const { getPlaces, start } = await setup();
    const typeOnly = await start({ canPush: false });
    expect((await typeOnly(2)).notice).toMatch(/^The paragraph has more lines/);
    expect(getPlaces()).toEqual(places);
  });
});
