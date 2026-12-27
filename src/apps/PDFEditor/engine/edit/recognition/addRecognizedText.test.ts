import { describe, expect, it } from 'vitest';

import { type Frame } from '../../../types/Geometry';
import { type RecognizedWord, type TextLine } from '../../../types/Text';
import { drawPage } from '../../core/drawPage';
import { createTestEngine } from '../../testing/createTestEngine';
import { createStream, createTestFile } from '../../testing/createTestFile';

describe('addRecognizedText', () => {
  const WORDS: RecognizedWord[] = [
    { frame: createFrame(40, 60, 50), text: 'Crème ' },
    { frame: createFrame(100, 60, 70), text: 'brûlée' },
    {
      frame: { ...createFrame(200, 120, 60), angle: 90 },
      text: 'e\ufb03cient',
    },
  ];

  function createFrame(x: number, y: number, width: number): Frame {
    return { angle: 0, height: 20, width, x, y };
  }

  const getText = ({ letters }: TextLine) =>
    letters.map(({ text }) => text).join('');

  const setup = async (content: string, page = '') => {
    const { engine, methods } = await createTestEngine();
    const open = (file: Uint8Array) => methods.openFile(file);

    open(
      createTestFile([
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents 4 0 R
          /Resources << /Font << /F1 5 0 R >> >> ${page} >>`,
        createStream('', content),
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      ]),
    );
    return {
      add: async (stepId = 1, version = getVersion()) =>
        methods.addRecognizedText({ pageId: 0, version, words: WORDS }, stepId),
      draw: () =>
        Buffer.from(
          drawPage(engine.pdfium, engine.document.getPage(0), 2).pixels,
        ),
      getTexts: () => methods.getTextLines(0).map(getText),
      methods,
      reopen: async () => {
        const { file } = await methods.saveFile();
        open(new Uint8Array(await file.arrayBuffer()));
      },
    };

    function getVersion(): number {
      return engine.document.state.pages[0].version;
    }
  };

  it('puts the words where they were read, without changing the look of the page', async () => {
    const { add, draw, getTexts, methods, reopen } = await setup(
      // The state of the page is not restored at its end
      '0.8 g 20 20 200 300 re f 0 0 100 100 re W n 2 0 0 0.5 10 30 cm',
      '/Rotate 90',
    );
    const before = draw();
    const texts = ['Crème brûlée', 'efficient'];
    const checkWords = () => {
      const [line, turnedLine] = methods.getTextLines(0);

      expect(getTexts()).toEqual(texts);
      expect(draw().equals(before)).toBe(true);
      expect(line.angle).toBeCloseTo(0);
      expect(line.x).toBeCloseTo(40, 0);
      expect(line.y).toBeCloseTo(60, 0);
      expect(line.height).toBeCloseTo(20, 0);
      expect(line.width).toBeCloseTo(130, 0);
      expect(line.x + line.letters[6].start).toBeCloseTo(100, 0);
      expect(turnedLine).toMatchObject({ angle: 90 });
      expect(turnedLine.x).toBeCloseTo(200, 0);
      expect(turnedLine.width).toBeCloseTo(60, 0);
    };

    expect(await add()).toBe(3);
    checkWords();
    expect(methods.searchText('creme brulee').matches).toHaveLength(1);

    methods.undo();
    expect(getTexts()).toEqual([]);
    methods.redo();
    checkWords();

    await reopen();
    checkWords();
  });

  it('only adds the words that the page does not have', async () => {
    const { add, getTexts, methods } = await setup(
      // The spacing would go on in what follows
      'BT /F1 20 Tf 30 325 Td (Creme) Tj 7 Tc 9 Tw 50 Tz 4 Ts ET',
    );

    expect(await add()).toBe(2);
    expect(getTexts()).toEqual(['Creme brûlée', 'efficient']);
    expect(methods.getTextLines(0)[1].y).toBeCloseTo(120, 0);
    expect(methods.getTextLines(0)[1].width).toBeCloseTo(60, 0);
  });

  it('goes with the other changes of the page', async () => {
    const { add, draw, getTexts, methods } = await setup(
      'BT /F1 20 Tf 40 100 Td (Below) Tj ET',
    );
    const before = draw();
    const texts = ['Below', 'Crème brûlée', 'efficient'];
    await add();
    methods.applyRedactions([
      { box: { height: 30, width: 140, x: 35, y: 55 }, pageId: 0 },
    ]);
    expect(getTexts()).toEqual(['Below', 'efficient']);

    methods.undo();
    expect(getTexts()).toEqual(texts);
    methods.undo();
    expect(getTexts()).toEqual(['Below']);
    methods.redo();
    expect(getTexts()).toEqual(texts);
    expect(draw().equals(before)).toBe(true);
  });

  it('leaves a page that changed since it was read', async () => {
    const { add, getTexts, methods } = await setup('');
    methods.rotatePages([0], 1);

    expect(await add(1, 0)).toBeUndefined();
    expect(getTexts()).toEqual([]);
  });
});
