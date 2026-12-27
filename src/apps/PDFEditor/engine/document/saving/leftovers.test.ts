import { describe, expect, it } from 'vitest';

import { type PagePicture } from '../../../types/Page';
import { drawPage } from '../../core/drawPage';
import { createTestEngine, readTestFile } from '../../testing/createTestEngine';
import { createStream, createTestFile } from '../../testing/createTestFile';
import { inflateStreams } from '../../testing/inflateStreams';

describe('what a saved file still holds', () => {
  const PICTURE = {
    box: { height: 10, width: 10, x: 5, y: 5 },
    color: '#ff0000',
    lineWidth: 1,
    type: 'rectangle' as const,
  };

  const setup = async (file: Uint8Array, password?: string) => {
    const { engine, methods } = await createTestEngine();
    methods.openFile(file, password);

    return {
      draw: (id = 0): PagePicture<Uint8ClampedArray> =>
        drawPage(engine.pdfium, engine.document.getPage(id), 1),
      methods,
      reopen: async (blob: Blob) =>
        methods.openFile(new Uint8Array(await blob.arrayBuffer()), password),
    };
  };

  /** Two pages, the second one with an annotation. The next objects are from 9. */
  const createPages = (
    objects: string[] = [],
    { catalog = '', content = '', resources = '', second = '' } = {},
  ) =>
    createTestFile([
      `<< /Type /Catalog /Pages 2 0 R ${catalog} >>`,
      `<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] /MediaBox [0 0 300 400]
        /Resources << /Font << /F1 7 0 R >> ${resources} >> >>`,
      '<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>',
      `<< /Type /Page /Parent 2 0 R /Contents 6 0 R /Annots [8 0 R] ${second} >>`,
      createStream('', 'BT /F1 20 Tf 50 350 Td (First) Tj ET'),
      createStream('', content),
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Annot /Subtype /Text /Rect [10 10 30 30] /Contents (A note) >>',
      ...objects,
    ]);

  const FORM = '/Type /XObject /Subtype /Form /BBox [0 0 300 400]';

  it('leaves nothing that only the removed pages draw, wherever it is listed', async () => {
    const { methods, reopen } = await setup(
      createPages(
        [
          createStream(
            '/Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 9 9] /XStep 9 /YStep 9 /Resources << >>',
            '% secret pattern\n0 0 5 5 re f',
          ),
          createStream(
            `${FORM} /Group << /S /Transparency /CS /DeviceGray >>`,
            '% secret mask\n0 0 50 50 re f',
          ),
          createStream(FORM, '% secret form\n0 0 5 5 re f'),
        ],
        {
          content:
            '/Pattern cs /P1 scn 0 0 50 50 re f /G1 gs 0 0 9 9 re f /Fm Do',
          resources: `/Pattern << /P1 9 0 R >> /XObject << /Fm 11 0 R >>
            /ExtGState << /G1 << /SMask << /S /Luminosity /G 10 0 R >> >> >>`,
        },
      ),
    );
    methods.rotatePages([0], 1);
    expect(await inflateStreams((await methods.saveFile()).file)).toMatch(
      /secret pattern[^]*secret mask[^]*secret form/,
    );

    const { file } = await methods.extractPages([0]);
    expect(await inflateStreams(file)).not.toContain('secret');
    await reopen(file);
    expect(methods.getTextLines(0)).toHaveLength(1);
  });

  it('leaves no description of a removed page', async () => {
    const { methods } = await setup(
      createPages(
        [
          '<< /Type /StructTreeRoot /ParentTree 10 0 R /K [12 0 R] >>',
          '<< /Nums [0 [11 0 R]] >>',
          // Out of the tree itself
          '<< /Type /StructElem /S /P /P 9 0 R /Pg 4 0 R /Alt (secret words) /K 0 >>',
          '<< /Type /StructElem /S /P /P 9 0 R /Pg 3 0 R /Alt (kept words) /K 0 >>',
        ],
        {
          catalog: '/StructTreeRoot 9 0 R',
          content: '/P << /MCID 0 >> BDC 0 0 9 9 re f EMC',
          second: '/StructParents 0',
        },
      ),
    );
    methods.removePages([1]);
    const content = await inflateStreams((await methods.saveFile()).file);

    expect(content).not.toContain('secret words');
    expect(content).toContain('kept words');
  });

  it('removes pages under an outline that is very deep', async () => {
    const depth = 3000;
    const { methods } = await setup(
      createPages(
        Array.from(
          { length: depth },
          (_, index) =>
            `<< /Title (Deep) /Parent ${index + 8} 0 R /Dest [4 0 R /Fit]
              ${index + 1 < depth ? `/First ${index + 10} 0 R /Last ${index + 10} 0 R /Count 1` : ''} >>`,
        ),
        { catalog: '/Outlines << /First 9 0 R /Last 9 0 R /Count 1 >>' },
      ),
    );
    methods.removePages([1]);

    await expect(methods.saveFile()).resolves.toMatchObject({
      differentPages: [],
    });
  });

  it('prints without the scripts, that the saved file keeps', async () => {
    const { methods } = await setup(
      createPages([], {
        catalog: `/OpenAction << /S /JavaScript /JS (secret\\(1\\)) >>
          /Names << /JavaScript << /Names [(a) << /S /JavaScript /JS (secret\\(2\\)) >>] >> >>`,
        second: '/AA << /O << /S /JavaScript /JS (secret\\(3\\)) >> >>',
      }),
    );
    methods.rotatePages([0], 1);

    expect(await inflateStreams(await methods.getPrintFile())).not.toMatch(
      /secret|JavaScript/,
    );
    expect(await inflateStreams((await methods.saveFile()).file)).toContain(
      'secret',
    );
  });

  it('keeps the colors that the pages of a protected file share', async () => {
    const { draw, methods, reopen } = await setup(
      await readTestFile('encrypted-rc4.pdf'),
      'user',
    );
    methods.unlockPermissions('owner');
    const before = draw();
    await methods.addAnnotation(0, PICTURE);
    const after = draw();

    methods.removePages([1]);
    await reopen((await methods.saveFile()).file);
    expect(draw()).toEqual(after);
    methods.deleteAnnotations(0, [methods.getAnnotations(0).at(-1)!.id]);
    expect(draw()).toEqual(before);
  });

  it('keeps an inline picture whose colors have a name in the page', async () => {
    const { draw, methods, reopen } = await setup(
      createPages([], {
        content:
          'q 99 0 0 99 9 9 cm BI /W 2 /H 1 /BPC 8 /CS /Cs1 /F /AHx ID 0001> EI Q',
        resources:
          '/ColorSpace << /Cs1 [/Indexed /DeviceRGB 1 <FF00000000FF>] >>',
      }),
    );
    await methods.insertPicture(
      1,
      new Blob([
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mNkWMDwn4GBgREACW4BovmtnDsAAAAASUVORK5CYII=',
          'base64',
        ),
      ]),
      { angle: 0, height: 20, width: 20, x: 200, y: 20 },
    );
    const before = draw(1);
    const { file } = await methods.saveFile();

    // The other apps do not know the names of the page in there
    expect(await inflateStreams(file)).not.toMatch(/\/CS ?\/Cs1/);
    await reopen(file);
    expect(draw(1)).toEqual(before);
  });
});
