import { parseXml, XML_DECLARATION } from './xml';

export const MAIN_XMLNS =
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

export const EMPTY_SHEET = `<worksheet xmlns="${MAIN_XMLNS}"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><sheetData/><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`;

export const EMPTY_STYLES = `<styleSheet xmlns="${MAIN_XMLNS}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** Content of a new part, in the variant of the format that the file uses. */
export function createContent(text: string, workbookSource: string): string {
  const { attributes, prefix } = parseXml(workbookSource);
  const xmlns = attributes.get(
    prefix ? `xmlns:${prefix.slice(0, -1)}` : 'xmlns',
  );

  return XML_DECLARATION + text.replace(MAIN_XMLNS, xmlns ?? MAIN_XMLNS);
}
