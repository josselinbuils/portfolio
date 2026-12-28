import { type CellStyle } from './CellStyle';
import { type ConditionalFormat } from './ConditionalFormat';
import { type FilterColumns } from './Filter';
import { type PivotTable } from './PivotTable';
import { type PrintSettings } from './PrintSettings';
import { type TableStyle } from './TableStyle';
import { type Theme } from './Theme';
import { type Validation } from './Validation';

export type Cell = {
  /** Cells that the formula fills, only for an array formula. They cannot be edited one by one. */
  arrayRange?: Range;
  /** Without its equals sign, in the syntax of the files: English names, commas between the arguments. */
  formula?: string;
  /** Whether the ranges of the formula give all their values, and its result can fill any number of cells. */
  isDynamic?: boolean;
  /** Index in the styles of the workbook. */
  styleIndex: number;
  /** What was typed or, for a formula, its last result in the file. */
  value?: CellValue;
};

/**
 * A note, or a thread of comments. The same object wherever it was moved or copied,
 * to find in the file all that the app does not know about it.
 */
export type CellComment = { text: string };

/** Such as #N/A. */
export type CellError = { error: string };

/** The same object for all its cells, wherever they were moved or copied. */
export type CellLink = {
  /** Whether only its first cell is known, as it has too many ones. */
  isLarge?: boolean;
  /** Address of the web page, empty for the other links. */
  page: string;
};

/** The dates are numbers, shown as dates by their format. */
export type CellValue = boolean | CellError | number | string;

export type Column = {
  isHidden?: boolean;
  /** For its empty cells, unless their row has one. */
  styleIndex?: number;
  /** In pixels, the default one if missing. */
  width?: number;
};

export type DefinedName = {
  formula: string;
  name: string;
  /** Only for a name that belongs to a sheet. */
  sheetId?: string;
};

/** Current value of a cell, calculated for a formula. */
export type GetValue = (
  sheetId: string,
  position: Position,
) => CellValue | undefined;

/** Side of an object, in pixels from the start of a row or column of the file. */
export type ObjectEdge = { index: number; offset: number };

export type ObjectSpan = { end: ObjectEdge; start: ObjectEdge };

/** Rows and columns start at 0, everywhere but in the addresses such as A1. */
export type Position = { column: number; row: number };

/** The four sides are part of the range. */
export type Range = {
  bottom: number;
  left: number;
  right: number;
  top: number;
};

export type Row = {
  cells: ReadonlyMap<number, Cell>;
  /** In pixels, the default one if missing. */
  height?: number;
  isHidden?: boolean;
  /** For its empty cells. */
  styleIndex?: number;
};

export type Sheet = {
  /**
   * Rows and columns added to the sheet of the file or removed from it, in order:
   * what the app does not know in the file moves with them when it is saved.
   */
  changes?: readonly StructureChange[];
  columns: ReadonlyMap<number, Column>;
  /** By address, such as B3. */
  comments: ReadonlyMap<string, CellComment>;
  conditionalFormats: readonly ConditionalFormat[];
  defaultColumnWidth: number;
  defaultRowHeight: number;
  /** Of a list that is not a table. */
  filter?: SheetFilter;
  frozen: { columns: number; rows: number };
  hasGridLines: boolean;
  /** Never changes, unlike the name. */
  id: string;
  isHidden: boolean;
  /** By address. */
  links: ReadonlyMap<string, CellLink>;
  merges: readonly Range[];
  name: string;
  objects: readonly SheetObject[];
  /** Sheet of the file that it was duplicated from. */
  originId?: string;
  /** The usual ones if missing, as in a sheet that no file has. */
  print?: PrintSettings;
  rows: ReadonlyMap<number, Row>;
  /** Only the first one of a cell counts. */
  validations: readonly Validation[];
  /** In the file, 1 if missing. */
  zoom?: number;
};

/** Content of the part that describes a chart, with the formulas of the cells that it shows. */
export type SheetChart = { source: string };

export type SheetFilter = {
  /** Only the ones that differ from the others. */
  columns: FilterColumns;
  /** With its headers. */
  range: Range;
};

/** Something placed over the cells. */
export type SheetObject = {
  /** When rows or columns are added or removed: stays there, moves with its first cell, or with all of them. */
  behavior: 'absolute' | 'oneCell' | 'twoCell';
  /** Changes of the sheet that were made before it was put there, none for its place in the file. */
  changeCount?: number;
  chart?: SheetChart;
  columns: ObjectSpan;
  /** Unique in its sheet. */
  id: string;
  /** Only for the pictures that a browser can show. */
  image?: Blob;
  kind: 'chart' | 'other' | 'picture';
  rows: ObjectSpan;
  /** Written in a shape. */
  text?: string;
};

/** Rows or columns added before an index, or removed from it. */
export type StructureChange = {
  axis: 'column' | 'row';
  count: number;
  index: number;
  sheetId: string;
  type: 'delete' | 'insert';
};

export type Table = {
  columns: readonly string[];
  /** Missing if its headers have no filter buttons. */
  filter?: FilterColumns;
  /** Whether its first row is already data. */
  hasNoHeaders?: boolean;
  hasTotals: boolean;
  name: string;
  /** With its headers and totals. */
  range: Range;
  sheetId: string;
  style?: TableStyle;
};

/**
 * Never mutated: an edit makes a new workbook that shares the sheets, the rows
 * and the cells that did not change. What changed is found by comparing them.
 */
export type Workbook = {
  /** Whether the values of the formulas in the file cannot be trusted. */
  hasOldValues?: boolean;
  /** Whether the formulas can use their own result, step by step. */
  isIterative?: boolean;
  names: readonly DefinedName[];
  pivots?: readonly PivotTable[];
  sheets: readonly Sheet[];
  /** New ones are added at the end. */
  styles: readonly CellStyle[];
  tables: readonly Table[];
  /** The one of Office if missing. */
  theme?: Theme;
  /** Whether the day 0 is in 1904 instead of 1900. */
  usesDates1904: boolean;
};
