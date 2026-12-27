import { describe, expect, it } from 'vitest';

import { createTestEngine } from '../../testing/createTestEngine';
import { createTestFile } from '../../testing/createTestFile';
import { readAddress } from './readTarget';

describe('links', () => {
  async function openTestFile() {
    const { methods } = await createTestEngine();
    methods.openFile(createTestFile());
    return methods;
  }

  it('only gives the places of the document and the addresses', async () => {
    const methods = await openTestFile();
    const box = { height: 20, width: 100, x: 50, y: 180 };

    expect(methods.getLinks(0)).toEqual([
      { box, target: { pageId: 1, type: 'page', y: 100 } },
      { box, target: { type: 'address', url: 'https://example.com/page' } },
    ]);
  });

  it('does not take the page of another file for one of its own', async () => {
    const { methods } = await createTestEngine();
    methods.openFile(
      createTestFile([
        '<< /Type /Catalog /Pages 2 0 R /Outlines 5 0 R >>',
        '<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 400] >>',
        '<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>',
        `<< /Type /Annot /Subtype /Link /Rect [0 0 9 9]
          /A << /S /GoToR /F (other.pdf) /D [0 /Fit] >> >>`,
        '<< /Type /Outlines /First 6 0 R /Last 6 0 R /Count 1 >>',
        `<< /Title (Other) /Parent 5 0 R
          /A << /S /GoToR /F (other.pdf) /D [0 /Fit] >> >>`,
      ]),
    );

    expect(methods.getLinks(0)).toEqual([]);
    expect(methods.getOutline()[0].target).toBeUndefined();
  });

  it('forgets a link that is redacted', async () => {
    const methods = await openTestFile();
    const box = { height: 20, width: 100, x: 50, y: 180 };

    methods.applyRedactions([{ box, pageId: 0 }]);
    expect(methods.getLinks(0)).toEqual([]);
    methods.undo();
    expect(methods.getLinks(0)).toHaveLength(2);
  });

  it('reads the outline', async () => {
    const methods = await openTestFile();

    expect(methods.getOutline()).toEqual([
      {
        children: [],
        isOpen: false,
        target: { pageId: 0, type: 'page', y: 100 },
        title: 'One',
      },
      {
        children: [
          {
            children: [],
            isOpen: false,
            target: { pageId: 2, type: 'page', y: 100 },
            title: 'Three',
          },
        ],
        isOpen: true,
        target: { pageId: 1, type: 'page', y: 0 },
        title: 'Two',
      },
    ]);
  });

  it('forgets what leads to a removed page', async () => {
    const methods = await openTestFile();

    methods.removePages([1]);
    expect(methods.getLinks(0)).toHaveLength(1);
    expect(methods.getOutline()).toMatchObject([
      { title: 'One' },
      { children: [{ title: 'Three' }], target: undefined, title: 'Two' },
    ]);
    methods.removePages([2]);
    expect(methods.getOutline().map(({ title }) => title)).toEqual(['One']);
  });

  it.each([
    ['https://example.com', 'https://example.com/'],
    ['www.example.com/a b', 'http://www.example.com/a%20b'],
    ['MAILTO:zoe@example.com', 'mailto:zoe@example.com'],
  ])('accepts the address %s', (address, url) => {
    expect(readAddress(address)).toEqual({ type: 'address', url });
  });

  it.each([
    'javascript:alert(1)',
    'file:///etc/passwd',
    'data:text/html,a',
    'a',
  ])('refuses the address %s', (address) => {
    expect(readAddress(address)).toBeUndefined();
  });
});
