import { describe, expect, it } from 'vitest';

import { createTestEngine, readTestFile } from '../../testing/createTestEngine';
import { createTestFile } from '../../testing/createTestFile';
import { inflateStreams } from '../../testing/inflateStreams';

describe('saveFile', () => {
  async function openTestFile(file = createTestFile(), password?: string) {
    const { engine, methods } = await createTestEngine();
    methods.openFile(file, password);

    return {
      engine,
      getTexts: () =>
        engine.document.pageIds.map((id) =>
          methods
            .getTextLines(id)
            .map(({ letters }) => letters.map(({ text }) => text).join(''))
            .join('\n'),
        ),
      methods,
      reopen: async (blob: Blob) =>
        methods.openFile(new Uint8Array(await blob.arrayBuffer()), password),
    };
  }

  it('gives the same file when nothing was changed', async () => {
    const { methods } = await openTestFile();
    methods.removePages([0]);
    methods.undo();
    const { file } = await methods.saveFile();

    expect(new Uint8Array(await file.arrayBuffer())).toEqual(createTestFile());
  });

  it.each([
    ['one by one', '1.4'],
    ['compressed together', '1.5'],
  ])('writes the pages in their new order, objects %s', async (_, version) => {
    const originalFile = createTestFile();
    originalFile.set(new TextEncoder().encode(`%PDF-${version}`));
    const { getTexts, methods, reopen } = await openTestFile(originalFile);
    methods.movePages([2], 0);
    methods.duplicatePages([1]);
    methods.rotatePages([0], 1);
    const { differentPages, file } = await methods.saveFile();

    expect(differentPages).toEqual([]);
    await reopen(file);
    expect(getTexts()).toEqual([
      'Third text',
      'First text',
      'Second text',
      'Second text',
    ]);
    expect(methods.getLinks(1)[0].target).toMatchObject({ pageId: 2 });
  });

  it('leaves nothing of a removed page', async () => {
    const { methods, reopen } = await openTestFile();
    await methods.setFieldValue(methods.getFields(1)[0].id, 'Hidden');
    const before = await inflateStreams((await methods.saveFile()).file);
    expect(before).toContain('Second text');
    expect(before).toContain('secret picture !');
    expect(before).toContain('Hidden');

    methods.removePages([1]);
    const { file } = await methods.saveFile();
    const after = await inflateStreams(file);
    expect(after).toContain('First text');
    expect(after).not.toContain('Second text');
    expect(after).not.toContain('secret picture !');
    expect(after).not.toContain('Hidden');
    expect(after).not.toContain('Your name');

    await reopen(file);
    expect(methods.getLinks(0)).toHaveLength(1);
    expect(methods.getOutline()).toMatchObject([
      { children: [], title: 'One' },
      { children: [{ target: { pageId: 1 }, title: 'Three' }], title: 'Two' },
    ]);
    expect(methods.getOutline()[1].target).toBeUndefined();
  });

  it('writes the numbers of the pages in their new order', async () => {
    const { engine, methods } = await openTestFile();
    methods.movePages([0], 3);
    const text = await inflateStreams((await methods.saveFile()).file);

    expect(text.replaceAll(/\s+/g, ' ')).toMatch(
      /\/Nums ?\[ ?0 .*\(A-\).* 2 <<.*\/S ?\/r/,
    );
    expect(engine.document.pageIds).toEqual([1, 2, 0]);
  });

  it('tells when the document was changed', async () => {
    const { methods } = await openTestFile();
    methods.rotatePages([0], 1);
    const text = await inflateStreams((await methods.saveFile()).file);
    const year = new Date().getUTCFullYear();

    expect(text).toContain(`<xmp:ModifyDate>${year}-`);
    expect(text).toMatch(new RegExp(`/ModDate ?\\(D:${year}`));
  });

  it('keeps the password and the permissions', async () => {
    const { engine, getTexts, methods, reopen } = await openTestFile(
      await readTestFile('encrypted.pdf'),
      'view',
    );
    const { info } = engine.document;

    expect(() => methods.removePages([0])).toThrow(
      'The author of this file does not allow this without their password.',
    );
    methods.unlockPermissions('master');
    methods.removePages([0]);
    const [text] = getTexts();
    const { file } = await methods.saveFile();

    expect(methods.openFile(new Uint8Array(await file.arrayBuffer()))).toEqual({
      type: 'locked',
    });
    await expect(reopen(file)).resolves.toEqual({ info, type: 'open' });
    expect(getTexts()[0]).toBe(text);
  });

  it('does not make a compressed file bigger', async () => {
    const file = await readTestFile('form.pdf');
    const { methods } = await openTestFile(file);
    methods.rotatePages([0], 2);

    expect((await methods.saveFile()).file.size).toBeLessThan(file.length);
  });

  it('extracts pages without changing the document', async () => {
    const { engine, getTexts, methods, reopen } = await openTestFile();
    const { file } = await methods.extractPages([2, 0]);

    expect(engine.document.state.isChanged).toBe(false);
    expect(await inflateStreams(file)).not.toContain('Second text');
    await reopen(file);
    expect(getTexts()).toEqual(['First text', 'Third text']);
  });
});
