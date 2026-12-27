import { describe, expect, it } from 'vitest';

import { createTestEngine, readTestFile } from '../../testing/createTestEngine';
import { createStream, createTestFile } from '../../testing/createTestFile';
import { inflateStreams } from '../../testing/inflateStreams';

describe('pages', () => {
  async function openTestFile() {
    const { engine, methods } = await createTestEngine();
    methods.openFile(createTestFile());

    return {
      engine,
      getHeights: () => engine.document.state.pages.map(({ height }) => height),
      getTexts: () =>
        engine.document.pageIds.map((id) =>
          methods
            .getTextLines(id)
            .map(({ letters }) => letters.map(({ text }) => text).join(''))
            .join('\n'),
        ),
      methods,
    };
  }

  const TEXTS = ['First text', 'Second text', 'Third text'];

  it('removes pages, but never all of them', async () => {
    const { getTexts, methods } = await openTestFile();

    methods.removePages([0, 2]);
    expect(getTexts()).toEqual(['Second text']);
    expect(() => methods.removePages([1])).toThrow(
      'A document needs at least one page.',
    );
    methods.undo();
    expect(getTexts()).toEqual(TEXTS);
  });

  it('moves pages to a place between the others', async () => {
    const { engine, methods } = await openTestFile();

    methods.movePages([2], 0);
    expect(engine.document.pageIds).toEqual([2, 0, 1]);
    methods.movePages([2, 0], 3);
    expect(engine.document.pageIds).toEqual([1, 2, 0]);
    methods.undo();
    methods.undo();
    expect(engine.document.pageIds).toEqual([0, 1, 2]);
  });

  it('does not record a move that changes nothing', async () => {
    const { engine, methods } = await openTestFile();

    methods.movePages([1], 2);
    expect(engine.document.state.canUndo).toBe(false);
  });

  it('turns pages', async () => {
    const { engine, methods } = await openTestFile();

    methods.rotatePages([0, 1], -1);
    expect(engine.document.state.pages[0]).toMatchObject({
      height: 300,
      turns: 3,
      version: 1,
      width: 400,
    });
    methods.rotatePages([0], 5);
    expect(engine.document.state.pages[0]).toMatchObject({
      height: 400,
      version: 2,
    });
    methods.undo();
    methods.undo();
    expect(engine.document.state.pages[1].height).toBe(500);
  });

  it('adds a blank page of the size of the previous one', async () => {
    const { getHeights, getTexts, methods } = await openTestFile();

    expect(methods.insertBlankPage(2)).toBe(3);
    expect(getHeights()).toEqual([400, 500, 500, 600]);
    expect(getTexts()[2]).toBe('');
    methods.undo();
    expect(getHeights()).toEqual([400, 500, 600]);
  });

  it('duplicates pages with their links and fields', async () => {
    const { getTexts, methods } = await openTestFile();

    methods.duplicatePages([1, 0]);
    expect(getTexts()).toEqual([
      'First text',
      'Second text',
      'First text',
      'Second text',
      'Third text',
    ]);
    expect(methods.getLinks(3)).toEqual(methods.getLinks(0));
    expect(methods.getFields(4)).toHaveLength(6);

    const [{ id }] = methods.getFields(4);
    await methods.setFieldValue(id, 'Copy');
    expect(methods.getFields(4)[0]).toMatchObject({ value: 'Copy' });
    expect(methods.getFields(1)[0]).toMatchObject({ value: '' });
  });

  it('does not duplicate what is deleted on the page', async () => {
    const { engine, methods } = await openTestFile();
    methods.openFile(await readTestFile('annotations.pdf'));
    const annotations = methods.getAnnotations(0);
    methods.deleteAnnotations(0, [annotations[0].id]);

    methods.duplicatePages([0]);
    expect(methods.getAnnotations(engine.document.pageIds[1])).toHaveLength(
      annotations.length - 1,
    );
  });

  it('adds the pages of another file with its links, fields and outline', async () => {
    const { getTexts, methods } = await openTestFile();
    const links = methods.getLinks(0);

    await expect(methods.insertFile(createTestFile(), 1)).resolves.toBe('open');
    expect(getTexts()).toEqual(['First text', ...TEXTS, ...TEXTS.slice(1)]);
    expect(methods.getLinks(3)).toEqual([
      { ...links[0], target: { ...links[0].target, pageId: 4 } },
      links[1],
    ]);
    expect(methods.getFields(4)).toHaveLength(6);
    expect(methods.getOutline().map(({ title }) => title)).toEqual([
      'One',
      'One',
      'Two',
      'Two',
    ]);
    expect(methods.getOutline()[2].children[0].target).toMatchObject({
      pageId: 5,
    });

    methods.undo();
    expect(getTexts()).toEqual(TEXTS);
    expect(methods.getOutline()).toHaveLength(2);
  });

  describe('with a file that asks to draw its fields again', () => {
    const createForm = (value: string, type = '/Tx') =>
      createTestFile([
        `<< /Type /Catalog /Pages 2 0 R /AcroForm << /NeedAppearances true
          /Fields [4 0 R] /DA (/F1 12 Tf 0 g) /DR << /Font << /F1 5 0 R >> >> >> >>`,
        '<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 400] >>',
        '<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>',
        `<< /Type /Annot /Subtype /Widget /F 4 /Rect [50 300 250 320]
          /FT ${type} /T (added) /V ${value} /AP << /N 6 0 R >> >>`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        createStream(
          '/Type /XObject /Subtype /Form /BBox [0 0 200 20]',
          'BT /F1 12 Tf (Old) Tj ET',
        ),
      ]);

    it('draws what they hold, and leaves the other ones as they are', async () => {
      const { methods } = await openTestFile();

      for (const value of ['First', 'Second']) {
        await methods.insertFile(createForm(`(${value})`), 0);
      }
      const content = await inflateStreams((await methods.saveFile()).file);
      expect(content).not.toContain('/NeedAppearances');
      expect(content).toMatch(/\(First\) Tj/);
      expect(content).toMatch(/\(Second\) Tj/);
      expect(content).not.toMatch(/\(Old\) Tj/);
    });

    it.each([
      ['a letter has no font', createForm('<FEFF65E5>')],
      [
        'a list can show another choice',
        createForm('(New)', '/Ch /Opt [(Old) (New)]'),
      ],
    ])('leaves it to the viewers when %s', async (_, file) => {
      const { methods } = await openTestFile();

      await methods.insertFile(file, 0);
      const content = await inflateStreams((await methods.saveFile()).file);
      expect(content).toContain('/NeedAppearances');
      expect(content).toMatch(/\(Old\) Tj/);
    });
  });

  it('asks for the password of the file to add', async () => {
    const { engine, methods } = await openTestFile();
    const file = await readTestFile('encrypted.pdf');

    await expect(methods.insertFile(file, 0)).resolves.toBe('locked');
    expect(engine.document.state.canUndo).toBe(false);
    await expect(methods.insertFile(file, 0, 'view')).resolves.toBe('open');
    expect(engine.document.pageIds).toHaveLength(33);
  });
});
