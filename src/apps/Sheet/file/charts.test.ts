import { describe, expect, it } from 'vitest';

import { setTitle } from '../charts/editChart';
import { createChart } from '../charts/helpers/chartXml';
import { changeStructure } from '../formulas/changeStructure';
import { copySheet } from '../formulas/copySheet';
import { createCalculator } from '../formulas/createCalculator';
import { type OpenedFile } from '../types/OpenedFile';
import { type SheetObject, type Workbook } from '../types/Workbook';
import { createFile } from './createFile';
import { readPart } from './helpers/zip';
import { readFile } from './readFile';
import { writeFile } from './writeFile';

describe('charts of a file', () => {
  const CHART = 'xl/charts/chart1.xml';
  const DRAWING = 'xl/drawings/drawing1.xml';

  function createObject(id: string, column: number): SheetObject {
    return {
      behavior: 'oneCell',
      changeCount: 0,
      chart: {
        source: createChart(
          'Column',
          [{ hasNumericCategories: false, values: 'Sheet1!$A$1:$A$3' }],
          false,
        ),
      },
      columns: createSpan(column),
      id,
      kind: 'chart',
      rows: createSpan(4),
    };
  }

  function createSpan(index: number): SheetObject['rows'] {
    return {
      end: { index: index + 5, offset: 10 },
      start: { index, offset: 4 },
    };
  }

  async function read(
    { parts }: OpenedFile,
    path: string,
  ): Promise<string | undefined> {
    const part = parts.get(path);

    return part && readPart(part);
  }

  async function save(
    file: OpenedFile,
    workbook: Workbook,
  ): Promise<OpenedFile> {
    return readFile(
      await writeFile(file, workbook, createCalculator(workbook).getValue),
    );
  }

  function setObjects(
    workbook: Workbook,
    change: (objects: readonly SheetObject[]) => SheetObject[],
  ): Workbook {
    const [sheet, ...others] = workbook.sheets;

    return {
      ...workbook,
      sheets: [{ ...sheet, objects: change(sheet.objects) }, ...others],
    };
  }

  async function openCharts(): Promise<OpenedFile> {
    const file = await createFile();

    return save(
      file,
      setObjects(file.workbook, () => [
        createObject('first', 2),
        createObject('second', 8),
      ]),
    );
  }

  it('adds some to a file that has none', async () => {
    const { workbook } = await openCharts();

    expect(workbook.sheets[0].objects).toEqual([
      { ...createObject('0', 2), changeCount: undefined },
      { ...createObject('1', 8), changeCount: undefined },
    ]);
  });

  it('removes one with its part, and leaves the bytes of the others', async () => {
    const file = await openCharts();
    const newFile = await save(
      file,
      setObjects(file.workbook, ([, second]) => [second]),
    );

    expect(newFile.parts.has(CHART)).toBe(false);
    expect(newFile.parts.get('xl/charts/chart2.xml')?.crc).toBe(
      file.parts.get('xl/charts/chart2.xml')?.crc,
    );
    expect(newFile.workbook.sheets[0].objects).toHaveLength(1);
  });

  it('moves one and changes its part, with the rows added before and after', async () => {
    const file = await openCharts();
    const { id: sheetId } = file.workbook.sheets[0];
    const insertRow = (workbook: Workbook): Workbook =>
      changeStructure(workbook, {
        axis: 'row',
        count: 1,
        index: 0,
        sheetId,
        type: 'insert',
      });
    const workbook = insertRow(
      setObjects(insertRow(file.workbook), ([first, second]) => [
        {
          ...first,
          changeCount: 1,
          chart: { source: setTitle(first.chart?.source ?? '', 'Tea') },
          rows: createSpan(20),
        },
        second,
      ]),
    );
    const newFile = await save(file, workbook);
    const [first, second] = newFile.workbook.sheets[0].objects;

    expect(first.rows).toEqual(createSpan(21));
    expect(first.columns).toEqual(createSpan(2));
    expect(second.rows).toEqual(createSpan(6));
    expect(await read(newFile, CHART)).toContain('<a:t>Tea</a:t>');

    for (const { chart } of [first, second]) {
      expect(chart?.source).toContain('Sheet1!$A$3:$A$5');
    }
    expect(await read(newFile, DRAWING)).toContain(
      '<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>2</xdr:col>',
    );
  });

  it('keeps the ones of a duplicated sheet, with their changes', async () => {
    const file = await openCharts();
    const copy = copySheet(file.workbook, file.workbook.sheets[0], {
      id: 'copy',
      name: 'Copy',
    });
    const [sheet, copiedSheet] = copy.sheets;
    const workbook = {
      ...copy,
      sheets: [
        sheet,
        { ...copiedSheet, objects: copiedSheet.objects.slice(0, 1) },
      ],
    };
    const { sheets } = (await save(file, workbook)).workbook;

    expect(sheets.map(({ objects }) => objects.length)).toEqual([2, 1]);
    expect(sheets[1].objects[0].chart?.source).toContain('Copy!$A$1:$A$3');
    expect(sheets[0].objects[0].chart).toEqual(sheet.objects[0].chart);
  });
});
