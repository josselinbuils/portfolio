import {
  type Cell,
  type CellValue,
  type Row,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { parseAddress } from '../addresses';

/** By address: values, formulas that start with an equals sign, or cells. */
type Content = Record<string, Cell | CellValue>;

/** For the tests: a workbook from the content of its sheets, by name. */
export function createTestWorkbook(
  contents: Record<string, Content>,
  options?: Partial<Workbook>,
): Workbook {
  return {
    names: [],
    sheets: Object.entries(contents).map(([name, content]) =>
      setTestCells(
        {
          columns: new Map(),
          comments: new Map(),
          conditionalFormats: [],
          defaultColumnWidth: 64,
          defaultRowHeight: 20,
          frozen: { columns: 0, rows: 0 },
          hasGridLines: true,
          id: name.toLowerCase(),
          isHidden: false,
          links: new Map(),
          merges: [],
          name,
          objects: [],
          rows: new Map(),
          validations: [],
        },
        content,
      ),
    ),
    styles: [],
    tables: [],
    usesDates1904: false,
    ...options,
  };
}

/** For the tests: the sheet with other cells. */
export function setTestCells(sheet: Sheet, content: Content): Sheet {
  const rows = new Map<number, Row>(sheet.rows);

  for (const [address, item] of Object.entries(content)) {
    const { column, row } = parseAddress(address) ?? { column: 0, row: 0 };
    const cells = new Map(rows.get(row)?.cells);
    cells.set(column, createCell(item));
    rows.set(row, { ...rows.get(row), cells });
  }
  return { ...sheet, rows };
}

function createCell(item: Cell | CellValue): Cell {
  if (typeof item === 'object' && 'styleIndex' in item) {
    return item;
  }
  return typeof item === 'string' && item.startsWith('=')
    ? { formula: item.slice(1), styleIndex: 0 }
    : { styleIndex: 0, value: item };
}
