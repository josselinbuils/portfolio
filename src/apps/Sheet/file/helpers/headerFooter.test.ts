import { describe, expect, it } from 'vitest';

import { setPageNumbers } from '../../print/helpers/pageNumbers';
import { createFile } from '../createFile';
import { readFile } from '../readFile';
import { writeFile } from '../writeFile';
import { createPart, readPart, writeZip } from './zip';

describe('headerFooter', () => {
  const SHEET = 'xl/worksheets/sheet1.xml';

  /** Adds page numbers to a sheet, and gives its source once saved. */
  async function number(content: string): Promise<string> {
    const parts = new Map((await createFile()).parts);

    parts.set(
      SHEET,
      await createPart(
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/>${content}</worksheet>`,
      ),
    );
    const file = await readFile(writeZip(parts));
    const { workbook } = file;
    const [{ print: settings, ...sheet }] = workbook.sheets;
    const data = await writeFile(
      file,
      {
        ...workbook,
        sheets: [
          {
            ...sheet,
            print: settings && {
              ...settings,
              headerFooter: setPageNumbers(settings.headerFooter, true),
            },
          },
        ],
      },
      () => undefined,
    );
    const part = (await readFile(data)).parts.get(SHEET);

    return part ? readPart(part) : '';
  }

  it('writes the texts that change, in the order of the format', async () => {
    expect(await number('<pageMargins left="1"/><drawing/>')).toContain(
      '<pageMargins left="1"/><headerFooter><oddFooter>&amp;CPage &amp;P of &amp;N</oddFooter></headerFooter><drawing/>',
    );
    expect(
      await number(
        '<headerFooter scaleWithDoc="0"><oddHeader>&amp;LA &lt; B </oddHeader></headerFooter>',
      ),
    ).toContain(
      '<headerFooter scaleWithDoc="0"><oddHeader xml:space="preserve">&amp;LA &lt; B </oddHeader><oddFooter>&amp;CPage &amp;P of &amp;N</oddFooter></headerFooter>',
    );
  });
});
