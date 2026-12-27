import { describe, expect, it } from 'vitest';

import { changeStructure } from '../formulas/changeStructure';
import { createCalculator } from '../formulas/createCalculator';
import { renameSheet } from '../formulas/renameSheet';
import { type ConditionalFormat } from '../types/ConditionalFormat';
import { type FilterColumns } from '../types/Filter';
import { type OpenedFile } from '../types/OpenedFile';
import { type Validation } from '../types/Validation';
import { type Cell, type Workbook } from '../types/Workbook';
import { createFile } from './createFile';
import { getStructureLimit } from './getStructureLimit';
import { createPart, readPart, writeZip } from './helpers/zip';
import { readFile } from './readFile';
import { writeFile } from './writeFile';

describe('xlsx', () => {
  const SHEET = 'xl/worksheets/sheet1.xml';
  const SHEET_RELATIONS = 'xl/worksheets/_rels/sheet1.xml.rels';
  const STYLES = 'xl/styles.xml';
  const WORKBOOK = 'xl/workbook.xml';
  const WORKBOOK_RELATIONS = 'xl/_rels/workbook.xml.rels';
  const NAMESPACES =
    'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const TYPES =
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  const TABLE_PARTS = {
    [SHEET]: createSheet(
      '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Tea</t></is></c><c r="B1" t="inlineStr"><is><t>Price</t></is></c></row><row r="2"><c r="A2"><v>1</v></c><c r="B2"><v>2</v></c><c r="D2"><f>SUM(Teas[Price])</f><v>2</v></c></row></sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts>',
    ),
    [SHEET_RELATIONS]: createRelations('table', '../tables/table1.xml'),
    'xl/tables/table1.xml': `<table ${NAMESPACES} id="1" name="Teas" displayName="Teas" ref="A1:B2"><autoFilter ref="A1:B2"/><tableColumns count="2"><tableColumn id="1" name="Tea"/><tableColumn id="2" name="Price"/></tableColumns></table>`,
  };

  function createRelations(type: string, target: string): string {
    return `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${TYPES}/${type}" Target="${target}"/></Relationships>`;
  }

  function createSheet(content: string): string {
    return `<worksheet ${NAMESPACES}>${content}</worksheet>`;
  }

  /** Other cells, or undefined to remove one, by address of one letter. */
  function edit(
    workbook: Workbook,
    cells: Record<string, Cell | undefined>,
  ): Workbook {
    const [sheet, ...others] = workbook.sheets;
    const rows = new Map(sheet.rows);

    Object.entries(cells).forEach(([address, cell]) => {
      const row = Number(address.slice(1)) - 1;
      const rowCells = new Map(rows.get(row)?.cells);
      const column = address.charCodeAt(0) - 65;

      if (cell) {
        rowCells.set(column, cell);
      } else {
        rowCells.delete(column);
      }
      rows.set(row, { ...rows.get(row), cells: rowCells });
    });
    return { ...workbook, sheets: [{ ...sheet, rows }, ...others] };
  }

  function getCell(
    { sheets }: Workbook,
    address: string,
    sheetIndex = 0,
  ): Cell | undefined {
    return sheets[sheetIndex].rows
      .get(Number(address.slice(1)) - 1)
      ?.cells.get(address.charCodeAt(0) - 65);
  }

  async function openParts(parts: Record<string, string>): Promise<OpenedFile> {
    const newParts = new Map((await createFile()).parts);

    for (const [path, content] of Object.entries(parts)) {
      newParts.set(path, await createPart(content));
    }
    return readFile(writeZip(newParts));
  }

  function openSheet(content: string): Promise<OpenedFile> {
    return openParts({ [SHEET]: createSheet(content) });
  }

  async function readSource(
    { parts }: OpenedFile,
    path: string,
  ): Promise<string> {
    const part = parts.get(path);

    return part ? readPart(part) : '';
  }

  /** The file as it is once saved and opened again. */
  async function save(
    file: OpenedFile,
    workbook: Workbook,
  ): Promise<OpenedFile> {
    const { getFilledRange, getValue, isOutdated, update } = createCalculator(
      file.workbook,
    );
    update(workbook);

    return readFile(
      await writeFile(file, workbook, getValue, isOutdated, getFilledRange),
    );
  }

  function getChangedPaths(file: OpenedFile, other: OpenedFile): string[] {
    return [...new Set([...file.parts.keys(), ...other.parts.keys()])]
      .filter((path) => {
        const [part, otherPart] = [file, other].map(({ parts }) =>
          parts.get(path),
        );

        return part?.crc !== otherPart?.crc || part?.size !== otherPart?.size;
      })
      .sort();
  }

  describe('readFile', () => {
    it('reads all the kinds of values', async () => {
      const { workbook } = await openParts({
        [SHEET]: createSheet(
          `<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="b"><v>1</v></c><c r="D1" t="e"><v>#N/A</v></c><c r="E1" t="d"><v>2024-12-26T12:00:00</v></c><c r="F1" t="str"><f>"a"&amp;"b"</f><v>ab</v></c><c r="G1" t="inlineStr"><is><r><t>in</t></r><r><t xml:space="preserve"> line</t></r></is></c></row><row><c><v>1.5</v></c><c/><c><v>-2E-3</v></c></row></sheetData>`,
        ),
        [WORKBOOK_RELATIONS]: createRelations(
          'worksheet',
          'worksheets/sheet1.xml',
        ).replace(
          '</Relationships>',
          `<Relationship Id="rId2" Type="${TYPES}/sharedStrings" Target="/xl/sharedStrings.xml"/></Relationships>`,
        ),
        'xl/sharedStrings.xml': `<sst ${NAMESPACES}><si><t>a &lt;b&gt; &#233;_x000a_c</t></si><si><r><t>rich </t></r><r><rPr><b/></rPr><t>text</t></r><rPh sb="0" eb="1"><t>no</t></rPh></si></sst>`,
      });

      expect(
        ['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'A2', 'C2'].map(
          (address) => getCell(workbook, address)?.value,
        ),
      ).toEqual([
        'a <b> é\nc',
        'rich text',
        true,
        { error: '#N/A' },
        45_652.5,
        'ab',
        'in line',
        1.5,
        -0.002,
      ]);
    });

    it('gives its own formula to each cell', async () => {
      const { workbook } = await openSheet(
        '<sheetData><row r="1"><c r="A1"><f t="shared" ref="A1:A2" si="0">B1+$C$1</f><v>1</v></c><c r="B1"><f t="array" ref="B1:C1">_xlfn._xlws.SORT(D1:E1)</f><v>1</v></c></row><row r="2"><c r="A2"><f t="shared" si="0"/><v>1</v></c></row></sheetData>',
      );

      expect(getCell(workbook, 'A2')?.formula).toBe('B2+$C$1');
      expect(getCell(workbook, 'B1')).toMatchObject({
        arrayRange: { bottom: 0, left: 1, right: 2, top: 0 },
        formula: 'SORT(D1:E1)',
      });
    });

    it('reads the layout and the styles', async () => {
      const { workbook } = await openParts({
        [SHEET]: createSheet(
          '<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane xSplit="1" ySplit="2" topLeftCell="B3" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="2" max="3" width="20" customWidth="1"/><col min="4" max="4" width="0" hidden="1"/></cols><sheetData><row r="1" ht="30" customHeight="1"><c r="A1" s="1"><v>1</v></c></row><row r="2" hidden="1"/></sheetData><mergeCells count="1"><mergeCell ref="B5:C6"/></mergeCells>',
        ),
        [STYLES]: `<styleSheet ${NAMESPACES}><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0&quot;x&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color indexed="10"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor theme="0" tint="-0.5"/></patternFill></fill></fills><borders count="2"><border/><border><top style="thin"><color rgb="FF112233"/></top></border></borders><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="164" fontId="1" fillId="2" borderId="1"><alignment horizontal="center" wrapText="1"/></xf></cellXfs></styleSheet>`,
      });
      const [sheet] = workbook.sheets;

      expect(sheet).toMatchObject({
        defaultRowHeight: 20,
        frozen: { columns: 1, rows: 2 },
        hasGridLines: false,
        merges: [{ bottom: 5, left: 1, right: 2, top: 4 }],
      });
      expect(sheet.columns.get(2)?.width).toBe(140);
      expect(sheet.columns.get(3)?.isHidden).toBe(true);
      expect(sheet.rows.get(0)?.height).toBe(40);
      expect(sheet.rows.get(1)?.isHidden).toBe(true);
      expect(workbook.styles[1]).toMatchObject({
        borderTop: { color: '#112233', kind: 'solid', width: 1 },
        color: '#ff0000',
        fill: '#808080',
        fontFamily: 'Arial',
        fontSize: 14,
        format: '0.0"x"',
        horizontal: 'center',
        isBold: true,
        isWrapped: true,
      });
    });

    it('reads the links, even the ones that it cannot open', async () => {
      const { workbook } = await openParts({
        [SHEET]: createSheet(
          '<sheetData/><hyperlinks><hyperlink ref="A1:A2" r:id="rId1" location="top"/><hyperlink ref="B1" location="Sheet1!C3"/></hyperlinks>',
        ),
        [SHEET_RELATIONS]: createRelations(
          'hyperlink',
          'https://example.com/',
        ).replace('/><', ' TargetMode="External"/><'),
      });

      expect([...workbook.sheets[0].links]).toEqual([
        ['A1', { page: 'https://example.com/#top' }],
        ['A2', { page: 'https://example.com/#top' }],
        ['B1', { page: '' }],
      ]);
    });

    it('says why a file cannot be opened', async () => {
      const { parts } = await createFile();
      const zip = writeZip(parts);
      const bigZip = zip.slice();
      const directory = new DataView(zip.buffer).getUint32(
        zip.length - 6,
        true,
      );
      new DataView(bigZip.buffer).setUint32(directory + 24, 0x7fffffff, true);
      const encryptedZip = zip.slice();
      encryptedZip[directory + 8] |= 1;
      const oldFile = [0xd0, 0xcf, 0x11, 0xe0];
      const encoder = new TextEncoder();

      await expect(readFile(new Uint8Array(oldFile))).rejects.toThrow(
        'old .xls file',
      );
      await expect(
        readFile(
          new Uint8Array([
            ...oldFile,
            ...encoder.encode('E\0n\0c\0r\0y\0p\0t\0'),
          ]),
        ),
      ).rejects.toThrow('protected by a password');
      await expect(readFile(encryptedZip)).rejects.toThrow('password');
      await expect(readFile(bigZip)).rejects.toThrow('too large');
      await expect(readFile(zip.slice(0, -40))).rejects.toThrow('damaged');
      await expect(readFile(encoder.encode('a,b'))).rejects.toThrow(
        'not a spreadsheet',
      );
      await expect(openParts({ mimetype: '' })).rejects.toThrow('OpenDocument');
    });

    it('stops when a part is larger than what the file says', async () => {
      const { parts } = await createFile();
      const part = await createPart('a'.repeat(1_000_000));
      const file = writeZip(new Map(parts).set(SHEET, { ...part, size: 10 }));

      await expect(readFile(file)).rejects.toThrow('damaged');
    });
  });

  describe('writeFile', () => {
    it('keeps all the parts as they were without edit', async () => {
      const file = await openSheet('<sheetData/><unknown a="1"/>');
      const newFile = await save(file, file.workbook);

      expect(newFile.parts).toEqual(file.parts);
    });

    it('only changes the sheet of an edited cell', async () => {
      const file = await openSheet(
        '<sheetData><row r="1" x="kept"><c r="A1"><v>1.0</v></c><c r="B1"><v>2</v></c></row></sheetData><unknown a="1"/>',
      );
      const value = ' <a> & "b"\u0007 _x0041_ é\n😀';
      const newFile = await save(
        file,
        edit(file.workbook, { B1: { styleIndex: 0, value } }),
      );
      const source = await readSource(newFile, SHEET);

      expect(getCell(newFile.workbook, 'B1')?.value).toBe(value);
      expect(getChangedPaths(file, newFile)).toEqual([SHEET]);
      expect(source).toContain('<c r="A1"><v>1.0</v></c>');
      expect(source).toContain('x="kept"');
      expect(source).toContain('<unknown a="1"/>');
    });

    it('writes the new styles, the layout and the formulas', async () => {
      const file = await openSheet(
        '<sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData><pageMargins left="1" right="1" top="1" bottom="1" header="0" footer="0"/>',
      );
      const { styles } = file.workbook;
      const workbook = edit(
        {
          ...file.workbook,
          names: [{ formula: 'Sheet1!$A$1', name: 'First' }],
          styles: [
            ...styles,
            { ...styles[0], fill: '#aabbcc', format: '0.0', isItalic: true },
          ],
        },
        {
          A1: { styleIndex: 1, value: 1 },
          C3: { formula: 'XLOOKUP(1,A1,A1)&"<"', styleIndex: 0 },
        },
      );
      const [sheet] = workbook.sheets;
      const newFile = await save(file, {
        ...workbook,
        sheets: [
          {
            ...sheet,
            columns: new Map([[1, { width: 100 }]]),
            frozen: { columns: 0, rows: 1 },
            merges: [{ bottom: 5, left: 0, right: 1, top: 4 }],
            rows: new Map(sheet.rows).set(1, { cells: new Map(), height: 50 }),
          },
        ],
      });
      const [newSheet] = newFile.workbook.sheets;

      expect(getChangedPaths(file, newFile)).toEqual([STYLES, WORKBOOK, SHEET]);
      expect(newFile.workbook.names).toEqual(workbook.names);
      expect(newFile.workbook.styles).toEqual(workbook.styles);
      expect(getCell(newFile.workbook, 'A1')?.styleIndex).toBe(1);
      expect(getCell(newFile.workbook, 'C3')).toMatchObject({
        formula: 'XLOOKUP(1,A1,A1)&"<"',
        value: '1<',
      });
      expect(await readSource(newFile, SHEET)).toContain('_xlfn.XLOOKUP(');
      expect(newSheet).toMatchObject({
        frozen: { columns: 0, rows: 1 },
        merges: [{ bottom: 5, left: 0, right: 1, top: 4 }],
      });
      expect(await readSource(newFile, SHEET)).toMatch(
        /<sheetViews>.*<cols>.*<sheetData>.*<mergeCells .*<pageMargins /,
      );
      expect(newSheet.columns.get(1)?.width).toBe(100);
      expect(newSheet.rows.get(1)?.height).toBe(50);
    });

    it('gives a formula to the cells that shared the one that was edited', async () => {
      const file = await openSheet(
        '<sheetData><row r="1"><c r="A1"><f t="shared" ref="A1:A3" si="0">B1+1</f><v>1</v></c></row><row r="2"><c r="A2"><f t="shared" si="0"/><v>1</v></c></row><row r="3"><c r="A3"><f t="shared" si="0"/><v>1</v></c></row></sheetData>',
      );
      const newFile = await save(
        file,
        edit(file.workbook, { A1: undefined, A2: { styleIndex: 0, value: 5 } }),
      );

      expect(getCell(newFile.workbook, 'A3')).toEqual({
        formula: 'B3+1',
        styleIndex: 0,
        value: 1,
      });
      expect(await readSource(newFile, SHEET)).not.toContain('shared');
    });

    it('asks to calculate again what cannot be calculated here', async () => {
      const file = await openSheet(
        '<sheetData><row r="1"><c r="A1"><v>1</v></c><c r="B1"><f>UNKNOWN(A1)</f><v>7</v></c></row></sheetData>',
      );
      const newFile = await save(
        file,
        edit(file.workbook, { A1: { styleIndex: 0, value: 2 } }),
      );

      expect(getCell(newFile.workbook, 'B1')?.value).toBe(7);
      expect(await readSource(newFile, WORKBOOK)).toContain(
        'fullCalcOnLoad="1"',
      );
    });

    it('saves the formulas that fill several cells', async () => {
      const file = await openSheet(
        '<sheetData><row r="1"><c r="A1"><v>2</v></c></row><row r="2"><c r="A2"><v>1</v></c></row></sheetData>',
      );
      const newFile = await save(
        file,
        edit(file.workbook, { C1: { formula: 'SORT(A1:A2)', styleIndex: 0 } }),
      );

      expect(getCell(newFile.workbook, 'C1')).toMatchObject({
        arrayRange: { bottom: 1, left: 2, right: 2, top: 0 },
        value: 1,
      });
      expect(getCell(newFile.workbook, 'C2')?.value).toBe(2);
      expect(await readSource(newFile, SHEET)).toContain(
        '<c r="C1" cm="1"><f t="array" ref="C1:C2">_xlfn._xlws.SORT(A1:A2)</f><v>1</v></c>',
      );
      expect(await readSource(newFile, 'xl/metadata.xml')).toContain('XLDAPR');
    });

    it('adds, renames, copies, moves and removes sheets', async () => {
      const file = await openSheet(
        '<sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData>',
      );
      const [sheet] = file.workbook.sheets;
      const { sheets, ...workbook } = renameSheet(
        file.workbook,
        sheet.id,
        "It's <1>",
      );
      const other = { ...sheet, id: 'other', name: 'Other', objects: [] };
      const newFile = await save(file, {
        ...workbook,
        names: [{ formula: '1', name: 'Local', sheetId: sheet.id }],
        sheets: [other, { ...sheet, id: 'copy', name: 'Copy' }, ...sheets],
      });

      expect(newFile.workbook.sheets.map(({ name }) => name)).toEqual([
        'Other',
        'Copy',
        "It's <1>",
      ]);
      expect(newFile.workbook.names[0].sheetId).toBe(SHEET);
      expect(getCell(newFile.workbook, 'A1', 1)?.value).toBe(1);

      const lastFile = await save(newFile, {
        ...newFile.workbook,
        names: [],
        sheets: newFile.workbook.sheets.slice(1, 2),
      });

      expect(lastFile.workbook.sheets.map(({ name }) => name)).toEqual([
        'Copy',
      ]);
      expect(lastFile.parts.size).toBe(file.parts.size);
    });

    it('refuses the names that a sheet cannot have', async () => {
      const file = await createFile();
      const [sheet] = file.workbook.sheets;
      const rename = (name: string) =>
        save(file, { ...file.workbook, sheets: [{ ...sheet, name }] });

      await expect(rename('a/b')).rejects.toThrow('cannot be the name');
      await expect(rename('a'.repeat(32))).rejects.toThrow(
        'cannot be the name',
      );
      await expect(
        save(file, {
          ...file.workbook,
          sheets: [sheet, { ...sheet, id: 'copy', name: 'SHEET1' }],
        }),
      ).rejects.toThrow('Two sheets');
    });

    it('moves what the app does not know with the rows', async () => {
      const file = await openParts({
        '[Content_Types].xml':
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>',
        [SHEET]: createSheet(
          '<sheetData><row r="3"><c r="B3"><v>1</v></c></row></sheetData><conditionalFormatting sqref="B3:B9"><cfRule type="iconSet" priority="1"><iconSet><cfvo type="percent" val="0"/><cfvo type="percent" val="33"/><cfvo type="percent" val="67"/></iconSet></cfRule></conditionalFormatting><dataValidations count="1"><dataValidation type="list" sqref="B3"><formula1>$D$3:$D$5</formula1></dataValidation></dataValidations><drawing r:id="rId1"/>',
        ),
        [SHEET_RELATIONS]: createRelations(
          'drawing',
          '../drawings/drawing1.xml',
        ),
        'xl/charts/chart1.xml':
          '<c:chartSpace xmlns:c="c"><c:f>Sheet1!$B$3:$B$9</c:f></c:chartSpace>',
        'xl/drawings/_rels/drawing1.xml.rels': createRelations(
          'chart',
          '../charts/chart1.xml',
        ),
        'xl/drawings/drawing1.xml':
          '<xdr:wsDr xmlns:xdr="xdr" xmlns:c="c" xmlns:r="r"><xdr:twoCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>4</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>5</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>9</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame><c:chart r:id="rId1"/></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>',
      });
      const newFile = await save(
        file,
        changeStructure(file.workbook, {
          axis: 'row',
          count: 2,
          index: 1,
          sheetId: SHEET,
          type: 'insert',
        }),
      );
      const source = await readSource(newFile, SHEET);

      expect(getCell(newFile.workbook, 'B5')?.value).toBe(1);
      expect(source).toContain('<conditionalFormatting sqref="B5:B11">');
      expect(source).toContain(
        'sqref="B5"><formula1>$D$5:$D$7</formula1></dataValidation>',
      );
      const chartSource = await readSource(newFile, 'xl/charts/chart1.xml');

      expect(chartSource).toContain('Sheet1!$B$5:$B$11');
      expect(newFile.workbook.sheets[0].objects).toEqual(
        file.workbook.sheets[0].objects.map((object) => ({
          ...object,
          chart: { source: chartSource },
          rows: {
            end: { index: 11, offset: 0 },
            start: { index: 6, offset: 0 },
          },
        })),
      );
    });

    it('moves the comments and the links with their cells', async () => {
      const id = '{9FE0EFFC-F649-7D41-B909-522703F4B7ED}';
      const file = await openParts({
        [SHEET]: createSheet(
          '<sheetData/><hyperlinks><hyperlink ref="A1:A2" r:id="rId4" tooltip="Tip"/><hyperlink ref="C1" location="Sheet1!C3"/></hyperlinks><legacyDrawing r:id="rId1"/>',
        ),
        [SHEET_RELATIONS]: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${TYPES}/vmlDrawing" Target="../drawings/vmlDrawing1.vml"/><Relationship Id="rId2" Type="${TYPES}/comments" Target="../comments1.xml"/><Relationship Id="rId3" Type="http://schemas.microsoft.com/office/2017/10/relationships/threadedComment" Target="../threadedComments/threadedComment1.xml"/><Relationship Id="rId4" Type="${TYPES}/hyperlink" Target="https://example.com/" TargetMode="External"/></Relationships>`,
        'xl/comments1.xml': `<comments ${NAMESPACES} xmlns:xr="xr"><authors><author>Ann</author><author>tc=${id}</author></authors><commentList><comment ref="B1" authorId="0"><text><r><rPr><b/></rPr><t>Old</t></r></text></comment><comment ref="B2" authorId="1" xr:uid="${id}"><text><t>For the old versions</t></text></comment></commentList></comments>`,
        'xl/drawings/vmlDrawing1.vml': `<xml xmlns:v="v" xmlns:o="o" xmlns:x="x"><v:shapetype id="_x0000_t202"/>${[
          0, 1,
        ]
          .map(
            (row) =>
              `<v:shape id="_x0000_s${1025 + row}" type="#_x0000_t202" fillcolor="#abcdef"><br><x:ClientData ObjectType="Note"><x:Anchor>2, 15, ${row}, 2, 4, 15, ${row + 4}, 1</x:Anchor><x:Row>${row}</x:Row><x:Column>1</x:Column></x:ClientData></v:shape>`,
          )
          .join('')}</xml>`,
        'xl/threadedComments/threadedComment1.xml': `<ThreadedComments xmlns="threads"><threadedComment ref="B2" personId="{P}" id="${id}"><text>New</text></threadedComment><threadedComment ref="B2" personId="{P}" id="{A}" parentId="${id}"><text>Answer</text></threadedComment></ThreadedComments>`,
      });
      const [sheet] = file.workbook.sheets;
      const { comments, links } = sheet;
      const [note, thread] = [...comments.values()];
      const [page, , place] = [...links.values()];
      const other = { ...sheet, id: 'other', name: 'Other', objects: [] };

      expect([note, thread]).toEqual([
        { text: 'Old' },
        { text: 'New\nAnswer' },
      ]);

      const newFile = await save(file, {
        ...file.workbook,
        sheets: [
          {
            ...sheet,
            comments: new Map([
              ['A5', thread],
              ['D9', thread],
            ]),
            links: new Map([
              ['A2', page],
              ['D9', place],
            ]),
          },
          {
            ...other,
            comments: new Map([
              ['A1', note],
              ['A2', { text: 'From <another> file' }],
              ['B1', thread],
            ]),
            links: new Map([
              ['A1', page],
              ['A2', page],
              ['A3', { page: 'https://example.com/?a&b' }],
            ]),
          },
        ],
      });
      const [first, second] = newFile.workbook.sheets;
      const read = (path: string) => readSource(newFile, path);

      expect([first.comments, first.links]).toEqual([
        new Map([
          ['A5', thread],
          ['D9', thread],
        ]),
        new Map([
          ['A2', page],
          ['D9', place],
        ]),
      ]);
      expect([second.comments, second.links]).toEqual([
        new Map([
          ['A1', note],
          ['A2', { text: 'From <another> file' }],
          ['B1', thread],
        ]),
        new Map([
          ['A1', page],
          ['A2', page],
          ['A3', { page: 'https://example.com/?a&b' }],
        ]),
      ]);
      expect(await read(SHEET)).toContain(
        '<hyperlinks><hyperlink ref="A2" r:id="rId4" tooltip="Tip"/><hyperlink ref="D9" location="Sheet1!C3"/></hyperlinks>',
      );
      expect(await read(second.id)).toMatch(
        /<legacyDrawing xmlns:r="[^"]*" r:id="rId\d"\/>/,
      );
      const frames = await read('xl/drawings/vmlDrawing1.vml');
      expect(frames.match(/<x:Anchor>[^<]*|<x:Row>\d+|<x:Column>\d+/g)).toEqual(
        [
          '<x:Anchor>1, 15, 4, 2, 3, 15, 8, 1',
          '<x:Row>4',
          '<x:Column>0',
          '<x:Anchor>4, 15, 8, 2, 6, 15, 12, 1',
          '<x:Row>8',
          '<x:Column>3',
        ],
      );
      expect(await read('xl/drawings/vmlDrawing2.vml')).toContain(
        'fillcolor="#abcdef"',
      );

      // Each copy of a comment has its own identifier, the one of its answers and of its note
      const sources = await Promise.all(
        ['1', '2'].flatMap((index) => [
          read(`xl/comments${index}.xml`),
          read(`xl/threadedComments/threadedComment${index}.xml`),
        ]),
      );
      const getIds = (text: string, pattern: RegExp) =>
        Array.from(text.matchAll(pattern), ([, item]) => item);
      const ids = sources.flatMap((text) =>
        getIds(text, /<threadedComment [^>]*\bid="([^"]*)"(?! parentId)/g),
      );

      expect(new Set(ids).size).toBe(3);
      expect(
        sources.flatMap((text) => getIds(text, / parentId="([^"]*)"/g)),
      ).toEqual(ids);
      expect(
        sources.flatMap((text) => getIds(text, /xr:uid="([^"]*)"/g)),
      ).toEqual(ids);
      ids.forEach((item) => expect(sources.join('')).toContain(`>tc=${item}<`));
    });

    it('reads and writes the zoom of the normal view', async () => {
      const file = await openParts({
        [SHEET]: createSheet(
          '<sheetViews><sheetView view="pageBreakPreview" zoomScale="60" zoomScaleNormal="85" workbookViewId="0"/></sheetViews><sheetData/>',
        ),
      });
      const { workbook } = file;
      const [sheet] = workbook.sheets;
      const newFile = await save(file, {
        ...workbook,
        sheets: [
          { ...sheet, zoom: 1.5 },
          { ...sheet, id: 'new', name: 'New', objects: [], zoom: 0.75 },
        ],
      });

      expect(sheet.zoom).toBe(0.85);
      expect(newFile.workbook.sheets.map(({ zoom }) => zoom)).toEqual([
        1.5, 0.75,
      ]);
      expect(await readSource(newFile, SHEET)).toContain(
        '<sheetView view="pageBreakPreview" zoomScale="60" zoomScaleNormal="150" workbookViewId="0"/>',
      );
    });

    it('refuses to damage what it cannot move', async () => {
      const file = await openParts({
        [SHEET_RELATIONS]: createRelations(
          'queryTable',
          '../queryTables/queryTable1.xml',
        ),
      });
      const [sheet] = file.workbook.sheets;

      expect(getStructureLimit(file, SHEET)).toContain(
        'a table linked to a data source',
      );
      await expect(
        save(file, {
          ...file.workbook,
          sheets: [{ ...sheet, id: 'copy', name: 'Copy' }, sheet],
        }),
      ).rejects.toThrow('cannot be duplicated');
    });

    it('only writes the criteria that change in a filter', async () => {
      const unknown = '<filterColumn colId="0"><top10 val="3"/></filterColumn>';
      const dates =
        '<filterColumn colId="2"><filters blank="1"><filter val="a &amp; b"/><dateGroupItem year="2024" month="3" dateTimeGrouping="month"/></filters></filterColumn>';
      const file = await openSheet(
        `<sheetData/><autoFilter ref="A1:D9" xr:uid="1">${unknown}<filterColumn colId="1" hiddenButton="1"/>${dates}</autoFilter><mergeCells count="1"><mergeCell ref="F1:G1"/></mergeCells>`,
      );
      const [sheet] = file.workbook.sheets;
      const { columns = new Map(), range } = sheet.filter ?? {};

      expect([...columns]).toEqual([
        [0, { criterion: { type: 'unknown' } }],
        [1, { hasNoButton: true }],
        [
          2,
          {
            criterion: {
              dates: [{ month: 3, year: 2024 }],
              hasBlanks: true,
              texts: ['a & b'],
              type: 'values',
            },
          },
        ],
      ]);

      const filterBy = async (newColumns: FilterColumns) =>
        readSource(
          await save(file, {
            ...file.workbook,
            sheets: [
              {
                ...sheet,
                filter: range && { columns: newColumns, range },
              },
            ],
          }),
          SHEET,
        );

      expect(
        await filterBy(
          new Map(columns).set(3, {
            criterion: {
              comparisons: [
                { operator: 'greaterThan', value: '1' },
                { operator: 'equal', value: '*"*' },
              ],
              needsAll: true,
              type: 'comparisons',
            },
          }),
        ),
      ).toContain(
        `<autoFilter ref="A1:D9" xr:uid="1">${unknown}<filterColumn colId="1" hiddenButton="1"/>${dates}<filterColumn colId="3"><customFilters and="1"><customFilter operator="greaterThan" val="1"/><customFilter val="*&quot;*"/></customFilters></filterColumn></autoFilter><mergeCells`,
      );

      // The columns move with their criteria
      const moved = await save(
        file,
        changeStructure(file.workbook, {
          axis: 'column',
          count: 1,
          index: 1,
          sheetId: sheet.id,
          type: 'delete',
        }),
      );
      expect(await readSource(moved, SHEET)).toContain(
        `<autoFilter ref="A1:C9" xr:uid="1">${unknown}${dates.replace('"2"', '"1"')}</autoFilter>`,
      );
    });

    it('filters the tables', async () => {
      const file = await openParts(TABLE_PARTS);
      const [table] = file.workbook.tables;
      const filterBy = async (filter: FilterColumns | undefined) =>
        readSource(
          await save(file, {
            ...file.workbook,
            tables: [{ ...table, filter }],
          }),
          'xl/tables/table1.xml',
        );

      expect(table.filter).toEqual(new Map());
      expect(await filterBy(undefined)).not.toContain('autoFilter');
      expect(
        await filterBy(
          new Map([
            [
              1,
              {
                criterion: {
                  dates: [{ day: 5, month: 1, year: 2024 }],
                  hasBlanks: false,
                  texts: ['2'],
                  type: 'values',
                },
              },
            ],
          ]),
        ),
      ).toContain(
        '<autoFilter ref="A1:B2"><filterColumn colId="1"><filters><filter val="2"/><dateGroupItem year="2024" month="1" day="5" dateTimeGrouping="day"/></filters></filterColumn></autoFilter>',
      );
    });

    it('only writes the conditional formats that change', async () => {
      const bar =
        '<conditionalFormatting sqref="B1:B9"><cfRule type="dataBar" priority="4"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="FF638EC6"/></dataBar><extLst><ext uri="{B025F937-C7B1-47D3-B67F-A62EFF666E3E}"><x14:id>{1}</x14:id></ext></extLst></cfRule></conditionalFormatting>';
      const other =
        '<conditionalFormatting sqref="A1:A9 C2" xr:uid="2"><cfRule type="cellIs" dxfId="0" priority="2" operator="lessThan"><formula>$D$1</formula></cfRule><cfRule type="aboveAverage" dxfId="0" priority="7"/></conditionalFormatting>';
      const file = await openParts({
        [SHEET]: createSheet(
          `<sheetData/>${other}${bar}<extLst><ext uri="{78C0D931-6437-407d-A8EE-F0AAD7539E65}"><x14:conditionalFormattings><x14:conditionalFormatting><x14:cfRule type="dataBar" id="{1}"/><xm:sqref>B1:B9</xm:sqref></x14:conditionalFormatting></x14:conditionalFormattings></ext></extLst>`,
        ),
        [STYLES]: `<styleSheet ${NAMESPACES}><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellXfs count="1"><xf/></cellXfs><cellStyles count="0"/><dxfs count="1"><dxf><font><b/></font></dxf></dxfs><tableStyles count="0"/></styleSheet>`,
      });
      const [sheet] = file.workbook.sheets;
      const [first, second, third] = sheet.conditionalFormats;
      const writeFormats = async (
        conditionalFormats: readonly ConditionalFormat[],
      ) => {
        const newFile = await save(file, {
          ...file.workbook,
          sheets: [{ ...sheet, conditionalFormats }],
        });

        return {
          formats: newFile.workbook.sheets[0].conditionalFormats,
          source: await readSource(newFile, SHEET),
          styles: await readSource(newFile, STYLES),
        };
      };

      expect([first.rule.type, second.rule.type, third.rule.type]).toEqual([
        'comparison',
        'dataBar',
        'formula',
      ]);

      // A new one before the others, and one of the file on fewer cells
      const [range] = first.ranges;
      const added = await writeFormats([
        {
          ranges: [range],
          rule: {
            operator: 'containsText',
            style: { color: '#8c2121', fill: '#f9d2d2' },
            text: '"a" & b',
            type: 'text',
          },
        },
        { ...first, ranges: [{ ...range, top: 2 }] },
        second,
        third,
      ]);
      expect(added.source).toContain(bar);
      expect(added.source).toContain(
        '<conditionalFormatting sqref="A1:A9 C2" xr:uid="2"><cfRule type="aboveAverage" dxfId="0" priority="7"/></conditionalFormatting><conditionalFormatting sqref="A3:A9" xr:uid="2"><cfRule type="cellIs" dxfId="0" priority="2" operator="lessThan"><formula>$D$1</formula></cfRule></conditionalFormatting>',
      );
      expect(added.source).toContain(
        '<conditionalFormatting sqref="A1:A9"><cfRule type="containsText" dxfId="1" priority="1" operator="containsText" text="&quot;a&quot; &amp; b"><formula>NOT(ISERROR(SEARCH(&quot;&quot;&quot;a&quot;&quot; &amp; b&quot;,A1)))</formula></cfRule>',
      );
      expect(added.styles).toContain(
        '<dxfs count="2"><dxf><font><b/></font></dxf><dxf><font><color rgb="FF8C2121"/></font><fill><patternFill><bgColor rgb="FFF9D2D2"/></patternFill></fill></dxf></dxfs><tableStyles',
      );
      expect(added.formats.map(({ rule }) => rule.type)).toEqual([
        'text',
        'comparison',
        'dataBar',
        'formula',
      ]);

      // The order is the one of the priorities
      const swapped = await writeFormats([second, first, third]);
      expect(swapped.source).toContain(
        other.replace('priority="2"', 'priority="5"'),
      );
      expect(swapped.source).toContain(bar);

      // The details of a bar leave with it, and come with a new one
      const removed = await writeFormats([first, third]);
      expect(removed.source).toBe(createSheet(`<sheetData/>${other}`));
      const { source } = await writeFormats([{ ...second, origin: undefined }]);
      const id = /<x14:id>(.*?)<\/x14:id>/.exec(source)?.[1] ?? '';
      expect(id).not.toBe('{1}');
      expect(source).not.toContain('{1}');
      expect(source).toContain(`<x14:cfRule type="dataBar" id="${id}">`);
      expect(source).toContain('<xm:sqref>B1:B9</xm:sqref>');
    });

    it('only writes the validations that change', async () => {
      const list =
        '<dataValidation type="list" allowBlank="1" showErrorMessage="1" prompt="Pick" sqref="A1:A9 C2" xr:uid="1"><formula1>"a &amp; b,c"</formula1></dataValidation>';
      const whole =
        '<dataValidation type="whole" errorStyle="warning" operator="greaterThan" showErrorMessage="1" sqref="B1"><formula1>$D$1</formula1></dataValidation>';
      const file = await openSheet(
        `<sheetData/><dataValidations count="2" xWindow="4">${list}${whole}</dataValidations><pageMargins left="1" right="1" top="1" bottom="1" header="1" footer="1"/>`,
      );
      const [sheet] = file.workbook.sheets;
      const [first, second] = sheet.validations;
      const [range] = first.ranges;
      const writeValidations = async (validations: readonly Validation[]) =>
        readSource(
          await save(file, {
            ...file.workbook,
            sheets: [{ ...sheet, validations }],
          }),
          SHEET,
        );
      const added: Validation = {
        ranges: [{ ...range, left: 4, right: 4 }],
        rule: {
          formulas: ['$F$1:$F$3'],
          hasArrow: true,
          isStrict: true,
          operator: 'between',
          type: 'list',
        },
      };
      const addedSource =
        '<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="E1:E9"><formula1>$F$1:$F$3</formula1></dataValidation>';

      expect(first.rule).toMatchObject({
        formulas: ['"a & b,c"'],
        isStrict: true,
        type: 'list',
      });
      expect(second.rule.isStrict).toBe(false);
      expect(
        await writeValidations([
          {
            ...first,
            ranges: [range],
            rule: { ...first.rule, formulas: ['"d"'], isStrict: false },
          },
          second,
          added,
        ]),
      ).toContain(
        `<dataValidations count="3" xWindow="4">${list
          .replace(' showErrorMessage="1"', '')
          .replace('A1:A9 C2', 'A1:A9')
          .replace(
            '"a &amp; b,c"',
            '&quot;d&quot;',
          )}${whole}${addedSource}</dataValidations><pageMargins`,
      );
      expect(await writeValidations([added])).toContain(
        `<sheetData/><dataValidations count="1">${addedSource}</dataValidations><pageMargins`,
      );
      expect(await writeValidations([])).toContain('<sheetData/><pageMargins');
    });

    it('names the columns of the tables and of their copies', async () => {
      const file = await openParts({
        ...TABLE_PARTS,
        'xl/tables/table1.xml': TABLE_PARTS['xl/tables/table1.xml'].replace(
          'name="Price"/>',
          'name="Price"><calculatedColumnFormula>Teas[[#This Row],[Tea]]+SUM(Teas[Price])</calculatedColumnFormula></tableColumn>',
        ),
      });
      const [sheet] = file.workbook.sheets;
      const [table] = file.workbook.tables;
      const value = 'Price [€]';
      const workbook = edit(file.workbook, { B1: { styleIndex: 0, value } });
      const newFile = await save(file, {
        ...workbook,
        sheets: [...workbook.sheets, { ...sheet, id: 'copy', name: 'Copy' }],
        tables: [
          { ...table, columns: ['Tea', value] },
          { ...table, name: 'Copies', sheetId: 'copy' },
        ],
      });

      expect(
        newFile.workbook.tables.map(({ columns, name }) => [name, ...columns]),
      ).toEqual([
        ['Teas', 'Tea', value],
        ['Copies', 'Tea', 'Price'],
      ]);
      expect(await readSource(newFile, 'xl/tables/table1.xml')).toContain(
        "Teas[[#This Row],[Tea]]+SUM(Teas[Price '[€']])",
      );
      expect(await readSource(newFile, 'xl/tables/table2.xml')).toContain(
        'Copies[[#This Row],[Tea]]+SUM(Copies[Price])',
      );
    });

    it('adds columns to the tables and removes the ones that are gone', async () => {
      const file = await openParts(TABLE_PARTS);
      const newFile = await save(
        file,
        changeStructure(file.workbook, {
          axis: 'column',
          count: 1,
          index: 1,
          sheetId: SHEET,
          type: 'insert',
        }),
      );

      expect(newFile.workbook.tables[0]).toMatchObject({
        columns: ['Tea', 'Column1', 'Price'],
        range: { bottom: 1, left: 0, right: 2, top: 0 },
      });

      const lastFile = await save(newFile, { ...newFile.workbook, tables: [] });

      expect(lastFile.parts.has('xl/tables/table1.xml')).toBe(false);
      expect(await readSource(lastFile, SHEET)).not.toContain('tablePart');
    });

    it('keeps the lists of the validations that come from another sheet', async () => {
      const validation =
        '<extLst><ext xmlns:x14="x14"><x14:dataValidations xmlns:xm="xm"><x14:dataValidation type="list"><x14:formula1><xm:f>Sheet1!$D$3:$D$5</xm:f></x14:formula1><xm:sqref>A3</xm:sqref></x14:dataValidation></x14:dataValidations></ext></extLst>';
      const file = await openSheet(`<sheetData/>${validation}`);
      const newFile = await save(
        file,
        changeStructure(file.workbook, {
          axis: 'row',
          count: 1,
          index: 1,
          sheetId: SHEET,
          type: 'insert',
        }),
      );

      expect(await readSource(newFile, SHEET)).toContain(
        validation.replace('$D$3:$D$5', '$D$4:$D$6').replace('A3', 'A4'),
      );
    });

    it('forgets the columns that are gone in the formulas of a table', async () => {
      const file = await openParts({
        ...TABLE_PARTS,
        'xl/tables/table1.xml': TABLE_PARTS['xl/tables/table1.xml'].replace(
          'name="Price"/>',
          'name="Price"><calculatedColumnFormula>SUM(Teas[Tea])</calculatedColumnFormula></tableColumn>',
        ),
      });
      const newFile = await save(
        file,
        changeStructure(file.workbook, {
          axis: 'column',
          count: 1,
          index: 0,
          sheetId: SHEET,
          type: 'delete',
        }),
      );

      expect(await readSource(newFile, 'xl/tables/table1.xml')).toContain(
        '<calculatedColumnFormula>SUM(#REF!)</calculatedColumnFormula>',
      );
    });

    it('selects a single tab once the active sheet is hidden', async () => {
      const file = await openSheet(
        '<sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews><sheetData/>',
      );
      const [sheet] = file.workbook.sheets;
      const twoSheets = await save(file, {
        ...file.workbook,
        sheets: [sheet, { ...sheet, id: 'other', name: 'Other' }],
      });
      const [first, second] = twoSheets.workbook.sheets;
      const newFile = await save(twoSheets, {
        ...twoSheets.workbook,
        sheets: [{ ...first, isHidden: true }, second],
      });
      const sources = await Promise.all(
        [first, second].map(({ id }) => readSource(newFile, id)),
      );

      expect(
        sources.map((source) => source.includes('tabSelected="1"')),
      ).toEqual([false, true]);
    });

    it('writes no size that Excel refuses', async () => {
      const file = await openSheet('<sheetData/>');
      const [sheet] = file.workbook.sheets;
      const newFile = await save(file, {
        ...file.workbook,
        sheets: [
          {
            ...sheet,
            columns: new Map([[0, { width: 5000 }]]),
            rows: new Map([[0, { cells: new Map(), height: 3000 }]]),
          },
        ],
      });
      const source = await readSource(newFile, SHEET);

      expect(source).toContain('width="255"');
      expect(source).toContain('ht="409.5"');
    });

    it('makes an ordinary file of a template', async () => {
      const { parts } = await createFile();
      const types = await readSource(
        { parts } as OpenedFile,
        '[Content_Types].xml',
      );
      const file = await openParts({
        '[Content_Types].xml': types.replace('.sheet.main', '.template.main'),
      });

      expect(
        await readSource(
          await save(file, file.workbook),
          '[Content_Types].xml',
        ),
      ).toBe(types);
    });

    it('tells which formulas give all the values of their ranges', async () => {
      const file = await openSheet(
        '<sheetData><row r="1"><c r="A1"><v>1</v></c><c r="B1"><v>2</v></c></row><row r="2"><c r="A2"><v>3</v></c><c r="B2"><v>4</v></c></row></sheetData>',
      );
      const newFile = await save(
        file,
        edit(file.workbook, {
          C1: { formula: 'SUM(A1:A2*B1:B2)', isDynamic: true, styleIndex: 0 },
          D1: { formula: 'SUM(A1:A2)', isDynamic: true, styleIndex: 0 },
          E1: { formula: 'A1:A2*2', styleIndex: 0 },
        }),
      );

      expect(await readSource(newFile, SHEET)).toContain(
        '<c r="C1" cm="1"><f t="array" ref="C1">SUM(A1:A2*B1:B2)</f><v>14</v></c><c r="D1"><f>SUM(A1:A2)</f><v>4</v></c><c r="E1"><f>A1:A2*2</f><v>2</v></c>',
      );
      expect(getCell(newFile.workbook, 'C1')).toMatchObject({
        isDynamic: true,
        value: 14,
      });
    });
  });
});
