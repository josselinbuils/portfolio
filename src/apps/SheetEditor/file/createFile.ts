import { type OpenedFile } from '../types/OpenedFile';
import { EMPTY_SHEET, EMPTY_STYLES, MAIN_XMLNS } from './helpers/emptyParts';
import {
  CONTENT_TYPES_PATH,
  CONTENT_TYPES_XMLNS,
  RELATION_TYPES,
  RELATIONS_XMLNS,
} from './helpers/relations';
import { XML_DECLARATION } from './helpers/xml';
import { createPart, writeZip } from './helpers/zip';
import { readFile } from './readFile';

const TYPES = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

const PARTS: Record<string, string> = {
  '_rels/.rels': `<Relationships xmlns="${RELATIONS_XMLNS}"><Relationship Id="rId1" Type="${RELATION_TYPES}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  [CONTENT_TYPES_PATH]: `<Types xmlns="${CONTENT_TYPES_XMLNS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPES}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TYPES}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPES}.styles+xml"/></Types>`,
  'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${RELATIONS_XMLNS}"><Relationship Id="rId1" Type="${RELATION_TYPES}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${RELATION_TYPES}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': EMPTY_STYLES,
  'xl/workbook.xml': `<workbook xmlns="${MAIN_XMLNS}" xmlns:r="${RELATION_TYPES}"><bookViews><workbookView/></bookViews><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/worksheets/sheet1.xml': EMPTY_SHEET,
};

/** With one empty sheet. */
export async function createFile(): Promise<OpenedFile> {
  const parts = await Promise.all(
    Object.entries(PARTS).map(
      async ([path, content]) =>
        [path, await createPart(XML_DECLARATION + content)] as const,
    ),
  );

  return readFile(writeZip(new Map(parts)));
}
