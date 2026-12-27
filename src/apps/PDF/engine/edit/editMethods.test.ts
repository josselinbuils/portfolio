import { describe, expect, it } from 'vitest';

import { type Box } from '../../types/Geometry';
import { type PagePicture } from '../../types/Page';
import { type PageObject } from '../../types/PageObject';
import { type TextLine, type TextStyle } from '../../types/Text';
import { getLettersFrame } from '../../utils/getLettersFrame';
import { drawPage } from '../core/drawPage';
import { getFrameBox } from '../core/geometry';
import { createTestEngine, readTestFile } from '../testing/createTestEngine';
import { createStream, createTestFile } from '../testing/createTestFile';
import { inflateStreams } from '../testing/inflateStreams';
import { comparePictures } from './content/comparePictures';

describe('edits', () => {
  /** Red on the left and blue on the right, to be turned by a quarter: red is above. */
  const JPEG =
    '/9j/4AAQSkZJRgABAQAAAQABAAD/4QAiRXhpZgAATU0AKgAAAAgAAQESAAMAAAABAAYAAAAAAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAIABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABkRAAIDAQAAAAAAAAAAAAAAAAAFQoHBQ//aAAwDAQACEQMRAD8AjpgEEnStFG8Lw//Z';
  /** A green pixel and a transparent one. */
  const PNG =
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mNkWMDwn4GBgREACW4BovmtnDsAAAAASUVORK5CYII=';
  const STYLE: TextStyle = {
    color: '#0000ff',
    font: 'sans',
    isBold: false,
    isItalic: false,
    size: 20,
  };

  const createPicture = (data: string, type: string) =>
    new Blob([Buffer.from(data, 'base64')], { type });

  /** A page of 300 by 400 points, whose font is F1. The next objects are from 6. */
  const createPage = (
    content: string,
    {
      catalog = '',
      contents = '4 0 R',
      objects = [] as string[],
      page = '',
      resources = '',
    } = {},
  ) =>
    createTestFile([
      `<< /Type /Catalog /Pages 2 0 R ${catalog} >>`,
      '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents ${contents}
        /Resources << /Font << /F1 5 0 R >> ${resources} >> ${page} >>`,
      createStream('', content),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      ...objects,
    ]);

  const getText = ({ letters }: TextLine) =>
    letters.map(({ text }) => text).join('');

  const setup = async (file: string | Uint8Array) => {
    const { engine, methods } = await createTestEngine();
    const open = (data: Uint8Array) => methods.openFile(data);
    const draw = () => drawPage(engine.pdfium, engine.document.getPage(0), 1);
    const getTexts = () => methods.getTextLines(0).map(getText);
    const findLine = (text: string) => {
      const line = methods
        .getTextLines(0)
        .find((other) => getText(other).includes(text));

      if (!line) {
        throw new Error(`${text} was not found.`);
      }
      return line;
    };

    open(typeof file === 'string' ? await readTestFile(file) : file);
    return {
      draw,
      findLine,
      getObjects: <Type extends PageObject['type']>(type: Type) =>
        methods
          .getObjects(0)
          .filter(
            (object): object is Extract<PageObject, { type: Type }> =>
              object.type === type,
          ),
      getTexts,
      methods,
      reopen: async () => {
        const { file: savedFile } = await methods.saveFile();
        open(new Uint8Array(await savedFile.arrayBuffer()));
      },
      /** Changes a part of the text of a line. */
      type: async (from: string, to: string, style?: Partial<TextStyle>) => {
        const { lines } = await methods.startTextEdit(0, findLine(from).id, {
          isAlone: true,
        });
        const edit = await methods.updateTextEdit({
          style,
          text: getText(lines[0]).replace(from, to),
        });
        methods.finishTextEdit();
        return edit;
      },
    };
  };

  const getColor = (
    { pixels, width }: PagePicture<Uint8ClampedArray>,
    x: number,
    y: number,
  ) => [...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)];

  const getBand = ({ height, y }: Box): Box => ({
    height: height + 4,
    width: 1000,
    x: 0,
    y: y - 2,
  });

  describe('text', () => {
    it('changes a word, pushes the rest of the line and leaves the rest of the page', async () => {
      const { draw, findLine, getTexts, methods, reopen, type } =
        await setup('plain-text.pdf');
      const texts = getTexts();
      const before = draw();
      const line = findLine('invidunt');
      const start = getText(line).indexOf('labore');

      const edit = await type('ut', 'at t');

      const newTexts = texts.with(1, texts[1].replace('ut', 'at t'));
      const after = draw();
      expect(getTexts()).toEqual(newTexts);
      expect(edit.notice).toBeUndefined();
      expect(comparePictures(before, after, getBand(line))).toBe(0);

      // What follows is at the same distance from each other
      const newLine = findLine('invidunt');
      const shift =
        newLine.letters[start + 2].start - line.letters[start].start;
      expect(shift).toBeGreaterThan(3);
      line.letters.slice(start).forEach((letter, index) => {
        expect(
          newLine.letters[start + 2 + index].start - letter.start,
        ).toBeCloseTo(shift, 1);
      });

      methods.undo();
      expect(comparePictures(before, draw())).toBe(0);
      methods.redo();
      expect(comparePictures(after, draw())).toBe(0);

      await reopen();
      expect(getTexts()).toEqual(newTexts);
      expect(comparePictures(after, draw())).toBe(0);
    });

    it('moves the words of a paragraph from a line to the next', async () => {
      const { draw, findLine, getTexts, methods, reopen } =
        await setup('plain-text.pdf');
      const texts = getTexts();
      const text = texts.join('');
      const longer = text.replace('ut labore', 'ut long labore');
      const before = draw();

      const { isWrapped, lines } = await methods.startTextEdit(
        0,
        findLine('invidunt').id,
      );
      expect(isWrapped).toBe(true);
      expect(lines.map(getText)).toEqual(texts);

      await methods.updateTextEdit({ text: longer });
      const newTexts = getTexts();
      expect(newTexts.join('')).toBe(longer);
      expect(newTexts[0]).toBe(texts[0]);
      expect(newTexts[1]).toMatch(/^invidunt ut long labore .* et $/);
      expect(newTexts[2]).toMatch(/^accusam et justo/);

      await methods.updateTextEdit({ text });
      expect(comparePictures(before, draw())).toBe(0);

      const alone = await methods.updateTextEdit({
        isWrapped: false,
        text: longer,
      });
      expect(alone.lines.map(getText)).toEqual(
        texts.with(1, texts[1].replace('ut', 'ut long')),
      );

      await methods.updateTextEdit({ isWrapped: true });
      const after = draw();
      methods.finishTextEdit();
      methods.undo();
      expect(comparePictures(before, draw())).toBe(0);
      methods.redo();
      expect(comparePictures(after, draw())).toBe(0);

      await reopen();
      expect(getTexts()).toEqual(newTexts);
      expect(comparePictures(after, draw())).toBe(0);
    });

    it('undoes at once what was typed letter by letter', async () => {
      const { findLine, getTexts, methods } = await setup('google-docs.pdf');
      const texts = getTexts();
      const text = 'Beautiful is better than ugly.';

      await methods.startTextEdit(0, findLine(text).id);
      await methods.updateTextEdit({ text: `${text} A` });
      await methods.updateTextEdit({ text: `${text} An` });
      methods.finishTextEdit();
      expect(getTexts()[1]).toBe(`${text} An`);

      methods.undo();
      expect(getTexts()).toEqual(texts);
      expect(methods.getObjects(0)).not.toHaveLength(0);
    });

    it('draws the letters that the font does not have with a similar one', async () => {
      const { getTexts, type } = await setup('plain-text.pdf');

      const { notice } = await type('Lorem', 'Łorem');

      expect(getTexts()[0]).toMatch(/^Łorem ipsum/);
      expect(notice).toBe(
        'The font of this text does not have Ł, drawn with a similar one.',
      );
    });

    it('changes the style of a line, and gives it back its font', async () => {
      const { findLine, getTexts, methods } = await setup('plain-text.pdf');
      const line = findLine('takimata sanctus est Lorem ipsum dolor sit amet.');
      const texts = getTexts();

      const { style } = await methods.startTextEdit(0, line.id, {
        isAlone: true,
      });
      expect(style).toEqual({
        color: '#000000',
        font: 'original',
        isBold: false,
        isItalic: false,
        size: 10,
      });

      const bold = await methods.updateTextEdit({
        style: { color: '#ff0000', isBold: true, size: 15 },
      });
      expect(bold.style).toEqual({
        color: '#ff0000',
        font: 'sans',
        isBold: true,
        isItalic: false,
        size: 15,
      });
      expect(bold.lines[0].height).toBeCloseTo(line.height * 1.5);
      expect(getTexts()).toEqual(texts);

      const { style: newStyle } = await methods.updateTextEdit({
        style: { isBold: false },
      });
      expect(newStyle.font).toBe('original');
    });

    it('changes a text drawn by a form, but not its other use', async () => {
      const { draw, getObjects, getTexts, type } = await setup(
        createPage('/Form Do q 1 0 0 1 0 -100 cm /Form Do Q', {
          objects: [
            createStream(
              '/Type /XObject /Subtype /Form /BBox [0 0 300 400] /Resources << /Font << /F1 5 0 R >> >>',
              '0 1 0 rg 20 290 100 5 re f 0 g BT /F1 20 Tf 20 300 Td (In a form) Tj ET',
            ),
          ],
          resources: '/XObject << /Form 6 0 R >>',
        }),
      );
      const before = draw();
      const [{ frame }] = getObjects('text');

      await type('form', 'shape');

      expect(getTexts()).toEqual(['In a shape', 'In a form']);
      expect(comparePictures(before, draw(), getBand(frame))).toBe(0);
    });

    it('changes a text whose letters are given apart from what is drawn', async () => {
      const { getTexts, reopen, type } = await setup(
        createPage(
          '/Span << /MCID 0 /ActualText (Dear) >> BDC BT /F1 20 Tf 20 350 Td (Dear) Tj ET EMC BT /F1 20 Tf 70 350 Td (John) Tj ET',
        ),
      );
      expect(getTexts()).toEqual(['Dear John']);

      await type('Dear', 'Dean');
      expect(getTexts()).toEqual(['Dean John']);

      await reopen();
      expect(getTexts()).toEqual(['Dean John']);
    });

    it('keeps the order of a page made of several streams', async () => {
      const { draw, getObjects, getTexts, methods, reopen, type } = await setup(
        createPage(
          'q 0.5 0 0 0.5 0 0 cm 7 Tc BT /F1 40 Tf 40 700 Td (Behind) Tj ET',
          {
            contents: '[4 0 R 6 0 R 7 0 R]',
            objects: [
              createStream('', '1 1 0 rg 0 600 100 100 re f'),
              createStream('', 'Q 0 1 1 rg 200 0 50 50 re f'),
            ],
          },
        ),
      );

      await type('Behind', 'Below');
      const typed = draw();
      await reopen();
      expect(getTexts()).toEqual(['Below']);
      expect(comparePictures(typed, draw())).toBe(0);
      const [{ id }] = getObjects('text');
      methods.orderObjects(0, [id], 'front');
      const ordered = draw();
      expect(comparePictures(typed, ordered)).toBeGreaterThan(0);
      await reopen();
      expect(comparePictures(ordered, draw())).toBe(0);
    });

    it('puts back the objects of a page that was saved empty', async () => {
      const { draw, getTexts, methods, reopen } = await setup('plain-text.pdf');
      const before = draw();
      const texts = getTexts();

      methods.deleteObjects(
        0,
        methods.getObjects(0).map(({ id }) => id),
      );
      await methods.saveFile();
      methods.undo();
      await reopen();

      expect(getTexts()).toEqual(texts);
      expect(comparePictures(before, draw())).toBe(0);
    });

    it('refuses the content of a layer, that it would show for good', async () => {
      const { draw, findLine, methods } = await setup(
        createPage('/Fm Do', {
          catalog: '/OCProperties << /OCGs [7 0 R] /D << /Order [7 0 R] >> >>',
          objects: [
            createStream(
              `/Type /XObject /Subtype /Form /BBox [0 0 300 400]
                /Resources << /Font << /F1 5 0 R >> /Properties << /L1 7 0 R >> >>`,
              '/OC /L1 BDC BT /F1 20 Tf 50 200 Td (Layered) Tj ET EMC',
            ),
            '<< /Type /OCG /Name (Layer) >>',
          ],
          resources: '/XObject << /Fm 6 0 R >>',
        }),
      );
      const before = draw();
      const edit = methods
        .startTextEdit(0, findLine('Layered').id)
        .then(async () => methods.updateTextEdit({ text: 'Changed' }));

      await expect(edit).rejects.toThrow('layer');
      expect(draw()).toEqual(before);
    });

    it('types the letters that a font has under other codes', async () => {
      const { getTexts, type } = await setup(
        createPage('BT /F2 20 Tf 50 300 Td (AB) Tj ET', {
          objects: [
            '<< /Type /Font /Subtype /Type1 /BaseFont /ABCDEF+Helvetica /ToUnicode 7 0 R >>',
            createStream(
              '',
              `begincmap 1 begincodespacerange <00> <FF> endcodespacerange
                2 beginbfchar <41> <0058> <42> <0059> endbfchar endcmap`,
            ),
          ],
          resources: '/Font << /F2 6 0 R >>',
        }),
      );
      expect(getTexts()).toEqual(['XY']);

      await type('Y', 'AXB');
      expect(getTexts()).toEqual(['XAXB']);
    });

    it('changes a text whose letters are drawn upside down by their font', async () => {
      const { draw, findLine, getTexts, type } = await setup(
        createPage('BT /T3 1 Tf 20 0 0 -20 50 300 Tm (aab) Tj ET', {
          objects: [
            `<< /Type /Font /Subtype /Type3 /FontBBox [0 -1 1 0]
              /FontMatrix [1 0 0 -1 0 0] /FirstChar 97 /LastChar 98 /Widths [1 1]
              /Encoding << /Differences [97 /a /b] >> /Resources << >>
              /CharProcs << /a 7 0 R /b 8 0 R >> >>`,
            createStream('', '1 0 0 -1 1 0 d1 0 -1 .8 .5 re f'),
            createStream('', '1 0 0 -1 1 0 d1 0 -1 .4 1 re f'),
          ],
          resources: '/Font << /T3 6 0 R >>',
        }),
      );
      const { height, y } = findLine('aab');
      expect([height, y].every((value) => value > 0)).toBe(true);

      await type('aab', 'aba');
      expect(getTexts()).toEqual(['aba']);
      expect(getColor(draw(), 88, 92)).toEqual([255, 255, 255]);
    });

    it('refuses a text that a drawing covers', async () => {
      const { type } = await setup(
        createPage(
          'BT /F1 20 Tf 20 350 Td (Hidden) Tj ET 1 0 0 rg 0 300 200 100 re f',
        ),
      );

      await expect(type('Hidden', 'Shown')).rejects.toThrow(
        'This text is not visible and cannot be changed.',
      );
    });

    it('refuses what it cannot write, and changes nothing', async () => {
      const { findLine, getTexts, methods } = await setup('plain-text.pdf');
      const texts = getTexts();

      await methods.startTextEdit(0, findLine('Lorem').id);

      await expect(methods.updateTextEdit({ text: 'مرحبا' })).rejects.toThrow(
        'Text in this writing can be moved and deleted, but not changed.',
      );
      await expect(methods.updateTextEdit({ text: '漢' })).rejects.toThrow(
        'The fonts of the app do not have the letter 漢.',
      );
      expect(getTexts()).toEqual(texts);
    });

    it('deletes a text left empty', async () => {
      const { getObjects, getTexts, type } = await setup('plain-text.pdf');
      const count = getObjects('text').length;

      const { lines } = await type(getTexts()[6], ' ');

      expect(lines[0].height).toBeGreaterThan(0);
      expect(getObjects('text')).toHaveLength(count - 1);
    });

    it('tells the style of most letters of the page', async () => {
      const { methods, type } = await setup('plain-text.pdf');
      const style = methods.getBodyStyle(0);

      expect(style).toMatchObject({ isBold: false, isItalic: false });

      const { style: lineStyle } = await type('e', 'e');

      expect(style?.size).toBeCloseTo(lineStyle.size, 0);
      expect((await setup(createPage(''))).methods.getBodyStyle(0)).toBe(
        undefined,
      );
    });

    it('tells when what is typed goes past the edge of the page', async () => {
      const { methods, type } = await setup(
        createPage('BT /F1 20 Tf 200 300 Td (Short) Tj ET'),
      );
      const text = 'This is a lot longer than what is left';

      expect((await type('Short', text)).notice).toContain('past the edge');
      await methods.startNewText(0, { x: 200, y: 50 }, STYLE);
      expect((await methods.updateTextEdit({ text })).notice).toContain(
        'past the edge',
      );
      expect(
        (await methods.updateTextEdit({ text: 'One\nmore' })).notice,
      ).toBeUndefined();
    });

    it('adds a text of several lines, that can be changed once the file is opened again', async () => {
      const { findLine, getObjects, getTexts, methods, reopen } = await setup(
        createPage(''),
      );

      await methods.startNewText(0, { x: 30, y: 50 }, STYLE);
      const { lines } = await methods.updateTextEdit({
        text: 'One\n\nThree é',
      });
      methods.finishTextEdit();

      expect(lines[0]).toMatchObject({ x: 30, y: 50 });
      expect(lines.map(getText)).toEqual(['One', '', 'Three é']);

      await reopen();
      const [object, ...others] = getObjects('text');
      expect(others).toEqual([]);
      expect(object.frame.x).toBeCloseTo(30);
      expect(getTexts()).toEqual(['One', 'Three é']);

      const edit = await methods.startTextEdit(0, findLine('Three').id);
      expect(edit.lines.map(getText)).toEqual(['One', '', 'Three é']);
      expect(edit.lines[0].x).toBeCloseTo(30);
      expect(edit.lines[0].y).toBeCloseTo(50);
      expect(edit.style).toEqual(STYLE);

      await methods.updateTextEdit({ text: 'One\nTwo' });
      expect(getTexts()).toEqual(['One', 'Two']);
    });
  });

  describe('objects', () => {
    /** A green square behind a red one, and a text on both. */
    const createSquares = () =>
      createPage(
        `0 1 0 rg 50 200 100 100 re f 1 0 0 rg 100 250 100 100 re f
        0 g BT /F1 20 Tf 60 280 Td (Squares) Tj ET`,
      );

    it('lists what a page draws, in order', async () => {
      const { methods } = await setup(createSquares());

      expect(methods.getObjects(0)).toMatchObject([
        { frame: { height: 100, width: 100, x: 50, y: 100 }, type: 'drawing' },
        { frame: { height: 100, width: 100, x: 100, y: 50 }, type: 'drawing' },
        { frame: { angle: 0 }, lineIds: [0], type: 'text' },
      ]);
    });

    it('moves and resizes several objects, that keep their identifiers', async () => {
      const { draw, getTexts, methods, reopen } = await setup(createSquares());
      const before = draw();
      const objects = methods.getObjects(0);
      const ids = objects.map(({ id }) => id);
      const from = { angle: 0, height: 150, width: 150, x: 50, y: 50 };
      const middle = { ...from, x: 0 };
      const to = { angle: 0, height: 75, width: 75, x: 200, y: 300 };

      methods.transformObjects(0, ids, from, middle, 1);
      methods.transformObjects(0, ids, middle, to, 1);

      const after = draw();
      expect(methods.getObjects(0).map(({ id }) => id)).toEqual(ids);
      expect(methods.getObjects(0)[0].frame).toMatchObject({
        height: 50,
        width: 50,
        x: 200,
        y: 325,
      });
      expect(getColor(after, 100, 100)).toEqual([255, 255, 255]);
      expect(getColor(after, 270, 305)).toEqual([255, 0, 0]);

      await reopen();
      expect(comparePictures(after, draw())).toBe(0);
      expect(getTexts()).toEqual(['Squares']);
      expect(comparePictures(before, after)).toBeGreaterThan(0);
    });

    it('undoes a move at once', async () => {
      const { draw, methods } = await setup(createSquares());
      const before = draw();
      const [{ frame, id }] = methods.getObjects(0);

      methods.transformObjects(0, [id], frame, { ...frame, x: 0 }, 1);
      methods.transformObjects(
        0,
        [id],
        { ...frame, x: 0 },
        { ...frame, angle: 30, x: 80 },
        1,
      );
      methods.undo();

      expect(comparePictures(before, draw())).toBe(0);
      expect(methods.getObjects(0)[0].frame).toEqual(frame);
    });

    it('brings an object in front of the ones that it touches, and deletes it', async () => {
      const { draw, methods } = await setup(createSquares());
      const [green, red, text] = methods.getObjects(0).map(({ id }) => id);

      methods.orderObjects(0, [green], 'forward');
      expect(getColor(draw(), 145, 145)).toEqual([0, 255, 0]);
      expect(methods.getObjects(0).map(({ id }) => id)).toEqual([
        red,
        green,
        text,
      ]);

      methods.orderObjects(0, [text], 'back');
      expect(methods.getObjects(0).map(({ id }) => id)).toEqual([
        text,
        red,
        green,
      ]);

      methods.deleteObjects(0, [green, text]);
      expect(getColor(draw(), 60, 190)).toEqual([255, 255, 255]);
      expect(methods.getObjects(0).map(({ id }) => id)).toEqual([red]);
    });

    it('refuses to change what is no longer there', async () => {
      const { methods } = await setup(createSquares());
      const [{ id }] = methods.getObjects(0);

      methods.deleteObjects(0, [id]);

      expect(() => methods.deleteObjects(0, [id])).toThrow(
        'The selection changed in the meantime. Select it again.',
      );
    });
  });

  describe('pictures', () => {
    const frame = { angle: 0, height: 100, width: 100, x: 50, y: 50 };

    it('inserts a PNG with its transparency', async () => {
      const { draw, getObjects, methods, reopen } = await setup(
        createPage('1 0 0 rg 0 0 300 400 re f'),
      );

      const id = await methods.insertPicture(
        0,
        createPicture(PNG, 'image/png'),
        frame,
      );

      expect(getObjects('picture')).toMatchObject([
        { frame, id, pixelHeight: 1, pixelWidth: 2 },
      ]);
      await reopen();
      expect(getColor(draw(), 60, 100)).toEqual([0, 160, 0]);
      expect(getColor(draw(), 145, 100)).toEqual([255, 0, 0]);
    });

    it('turns a photo as its camera says, and gives its file back', async () => {
      const { draw, methods } = await setup(createPage(''));
      const picture = createPicture(JPEG, 'image/jpeg');

      const id = await methods.insertPicture(0, picture, frame);

      const [topRed, , topBlue] = getColor(draw(), 100, 60);
      const [bottomRed, , bottomBlue] = getColor(draw(), 100, 140);
      expect(topRed).toBeGreaterThan(topBlue + 100);
      expect(bottomBlue).toBeGreaterThan(bottomRed + 100);
      const saved = methods.getPicture(0, id);
      expect(saved.type).toBe('image/jpeg');
      expect(await saved.bytes()).toEqual(await picture.bytes());
    });

    it('replaces a picture, whose proportions are kept in the same frame', async () => {
      const { getObjects, methods } = await setup(createPage(''));
      const id = await methods.insertPicture(
        0,
        createPicture(PNG, 'image/png'),
        frame,
      );

      await methods.replacePicture(0, id, createPicture(JPEG, 'image/jpeg'));

      const [picture] = getObjects('picture');
      expect(picture).toMatchObject({ id, pixelHeight: 8, pixelWidth: 16 });
      expect(picture.frame.height).toBeCloseTo(100);
      expect(picture.frame.width).toBeCloseTo(50);
      expect(picture.frame.x).toBeCloseTo(75);
    });

    it('refuses the other files', async () => {
      const { methods } = await setup(createPage(''));

      await expect(
        methods.insertPicture(0, new Blob(['GIF89a']), frame),
      ).rejects.toThrow('Only PNG and JPEG pictures can be added.');
    });
  });

  describe('redaction', () => {
    /** All that repeats the name that the page draws. */
    const createLetter = () =>
      createPage(
        `BT /F1 20 Tf 20 350 Td (Dear ) Tj
        /P << /MCID 0 /ActualText (John Smith) >> BDC [(J) 20 (ohn Smith)] TJ EMC
        (, hello) Tj ET
        q 100 0 0 100 20 200 cm /Im Do Q`,
        {
          catalog:
            '/Metadata 7 0 R /Outlines 8 0 R /StructTreeRoot 11 0 R /MarkInfo << /Marked true >>',
          objects: [
            createStream(
              '/Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceGray /BitsPerComponent 8',
              '@@@@@@@@@@@@@@@@',
            ),
            createStream(
              '/Type /Metadata /Subtype /XML',
              '<x:xmpmeta xmlns:x="adobe:ns:meta/"><dc:title>For John Smith</dc:title></x:xmpmeta>',
            ),
            '<< /Type /Outlines /First 9 0 R /Last 10 0 R /Count 2 >>',
            '<< /Title <FEFF004A006F0068006E00200053006D006900740068> /Parent 8 0 R /Next 10 0 R >>',
            '<< /Title (To John Smith) /Parent 8 0 R /Prev 9 0 R >>',
            '<< /Type /StructTreeRoot /K 12 0 R /ParentTree << /Nums [0 [12 0 R]] >> >>',
            '<< /Type /StructElem /S /P /P 11 0 R /Pg 3 0 R /K 0 /Alt (A letter to John Smith) >>',
            '<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [70 340 180 370] /A << /S /URI /URI (https://example.com/john-smith) >> >>',
            '<< /Type /Annot /Subtype /Text /Rect [250 20 270 40] /Contents (Kept) >>',
          ],
          page: '/StructParents 0 /Annots [13 0 R 14 0 R]',
          resources: '/XObject << /Im 6 0 R >>',
        },
      );

    const findName = (line: TextLine) => {
      const start = getText(line).indexOf('John');
      return getFrameBox(getLettersFrame(line, start, start + 9));
    };

    /** What the file says in any encoding, the texts that the pages draw cut in pieces included. */
    const readAll = async (file: Blob) => {
      const content = await inflateStreams(file);
      const strings = Array.from(
        content.matchAll(/<([\dA-F\s]+)>|\(((?:[^\\()]|\\[^])*)\)/gi),
        (match) =>
          match.at(2) ?? Buffer.from(match[1], 'hex').toString('latin1'),
      );

      return `${content} ${strings.join('')}`.replaceAll(/[\0\s]/g, '');
    };

    it('removes a name, its other copies and nothing else', async () => {
      const { draw, findLine, getTexts, methods } = await setup(createLetter());
      const line = findLine('John');
      const before = draw();
      const box = findName(line);
      const areas = [{ box, pageId: 0 }];
      expect(await readAll((await methods.saveFile()).file)).toMatch(/John/i);

      expect(methods.checkRedactions(areas)).toEqual([
        'The note, link or field that touches the areas is removed whole.',
        'The gaps left in the lines still show how wide the removed words were.',
        'The properties and the outline of the document lose the same words.',
      ]);
      methods.applyRedactions(areas);

      const after = draw();
      expect(getTexts().slice(0, 2)).toEqual(['Dear ', ', hello']);
      expect(
        findLine('hello').letters.at(-1)!.end + findLine('hello').x,
      ).toBeCloseTo(line.letters.at(-1)!.end + line.x, 1);
      // A pixel more, as the area ends in the middle of some
      expect(
        comparePictures(before, after, {
          height: box.height + 2,
          width: box.width + 2,
          x: box.x - 1,
          y: box.y - 1,
        }),
      ).toBe(0);
      expect(
        getColor(after, Math.round(box.x + 5), Math.round(box.y + 5)),
      ).toEqual([0, 0, 0]);

      const { file } = await methods.saveFile();
      const content = await readAll(file);
      expect(content).not.toMatch(/John|Smith/i);
      expect(content).toContain('Kept');
      expect(content).toContain('hello');
    });

    it('comes back when it is undone', async () => {
      const { draw, findLine, getTexts, methods, reopen } =
        await setup(createLetter());
      const texts = getTexts();
      const before = draw();

      methods.applyRedactions([
        { box: findName(findLine('John')), pageId: 0 },
        { box: { height: 50, width: 50, x: 40, y: 120 }, pageId: 0 },
      ]);
      methods.undo();

      expect(getTexts()).toEqual(texts);
      expect(comparePictures(before, draw())).toBe(0);
      expect(methods.getOutline()[0].title).toBe('John Smith');

      await reopen();
      expect(getTexts()).toEqual(texts);
      expect(comparePictures(before, draw())).toBe(0);
    });

    it('removes a field with its value, wherever it is shown', async () => {
      const widget = (y: number) =>
        `<< /Type /Annot /Subtype /Widget /Parent 6 0 R /P 3 0 R /Rect [20 ${y} 220 ${y + 20}] /AP << /N 9 0 R >> >>`;
      const { methods } = await setup(
        createPage('', {
          catalog: '/AcroForm << /Fields [6 0 R] >>',
          objects: [
            '<< /FT /Tx /T (name) /V (John Smith) /Kids [7 0 R 8 0 R] >>',
            widget(300),
            widget(100),
            createStream(
              '/Type /XObject /Subtype /Form /BBox [0 0 200 20] /Resources << /Font << /F1 5 0 R >> >>',
              'BT /F1 12 Tf 2 5 Td (John Smith) Tj ET',
            ),
          ],
          page: '/Annots [7 0 R 8 0 R]',
        }),
      );
      const areas = [
        { box: { height: 5, width: 50, x: 30, y: 90 }, pageId: 0 },
      ];

      expect(methods.checkRedactions(areas)).toEqual([
        'The 2 notes, links or fields that touch the areas are removed whole.',
        'A field goes with its other places in the document, that show the same value.',
      ]);
      methods.applyRedactions(areas);

      expect(await readAll((await methods.saveFile()).file)).not.toMatch(
        /John|Smith/,
      );
      methods.undo();
      expect(methods.getFields(0)).toMatchObject([
        { value: 'John Smith' },
        { value: 'John Smith' },
      ]);
    });

    it('tells when a page hides the same words around what it shows', async () => {
      const { findLine, methods } = await setup(
        createPage(
          'BT /F1 20 Tf 20 350 Td (Dear John Smith) Tj 0 100 Td (John Smith) Tj ET',
        ),
      );

      expect(
        methods.checkRedactions([
          { box: findName(findLine('John')), pageId: 0 },
        ]),
      ).toEqual([
        'The gaps left in the lines still show how wide the removed words were.',
        'The same words stay out of sight around what is shown of page 1.',
      ]);
    });

    it('removes a text that a pattern repeats', async () => {
      const { draw, methods } = await setup(
        createPage('/Pattern cs /P1 scn 0 0 300 400 re f', {
          objects: [
            createStream(
              `/Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1
                /BBox [0 0 300 400] /XStep 300 /YStep 400
                /Resources << /Font << /F1 5 0 R >> >>`,
              'BT /F1 20 Tf 50 300 Td (John Smith) Tj ET',
            ),
          ],
          resources: '/Pattern << /P1 6 0 R >>',
        }),
      );
      const before = draw();

      methods.applyRedactions([
        { box: { height: 30, width: 200, x: 40, y: 75 }, pageId: 0 },
      ]);
      expect(await readAll((await methods.saveFile()).file)).not.toMatch(
        /John|Smith/,
      );
      methods.undo();
      expect(comparePictures(before, draw())).toBe(0);
    });

    it('removes what describes the same words, and tells where they stay', async () => {
      const { findLine, methods } = await setup(
        createPage(
          '/P << /MCID 0 /ActualText (Dear John Smith) >> BDC BT /F1 20 Tf 50 300 Td (Dear John Smith) Tj ET EMC',
          {
            catalog: `/StructTreeRoot << /Type /StructTreeRoot /K [6 0 R]
              /ParentTree << /Nums [0 [6 0 R]] >> >>
              /Names << /Dests << /Names [(John Smith) [3 0 R /Fit]] >> >>`,
            objects: [
              `<< /Type /StructElem /S /P /P 1 0 R /Pg 3 0 R /K 0
                /Alt (A letter to John Smith) >>`,
            ],
            page: '/StructParents 0',
          },
        ),
      );

      methods.applyRedactions([{ box: findName(findLine('John')), pageId: 0 }]);
      const { file, leftTexts } = await methods.saveFile();
      const content = await inflateStreams(file);
      expect(leftTexts).toEqual(['John Smith']);
      // The name of the place, that links can use
      expect(content.match(/John/g)).toHaveLength(1);
      expect(content).not.toContain('letter to John');
    });

    it('erases the pixels of a picture', async () => {
      const { draw, getObjects, methods, reopen } = await setup(createLetter());
      const [{ frame }] = getObjects('picture');

      methods.applyRedactions([
        { box: { ...getFrameBox(frame), height: 50 }, pageId: 0 },
      ]);
      await reopen();
      // Without the black area that is drawn over it
      const drawings = getObjects('drawing').map(({ id }) => id);
      methods.deleteObjects(0, drawings);

      expect(getColor(draw(), 70, 110)).toEqual([255, 255, 255]);
      expect(getColor(draw(), 70, 190)).toEqual([64, 64, 64]);
    });
  });
});
