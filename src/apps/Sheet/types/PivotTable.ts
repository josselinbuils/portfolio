import { type TableStyle } from './TableStyle';
import { type CellValue, type Range } from './Workbook';

/** Field that gathers the dates of a column. */
export type DateGroup = {
  column: string;
  /** Texts of its values, when the file has its own ones. */
  labels?: readonly string[];
  /** Same as the one of the column when it takes the place of its dates. */
  name: string;
  unit: DateUnit;
};

export type DateUnit = 'days' | 'months' | 'quarters' | 'years';

export type PivotCalculation = 'average' | 'count' | 'max' | 'min' | 'sum';

/** Texts of its cells, which each app writes in the language of its user. */
export type PivotCaptions = {
  /** For a filter that keeps everything. */
  all: string;
  /** For an empty cell of the source. */
  blank: string;
  columns: string;
  grandTotal: string;
  rows: string;
  /** For a filter that keeps several values. */
  several: string;
  /** Written with the name of a group or of a value. */
  total: string;
  values: string;
};

/** What a pivot table shows. The columns of its source are known by their names. */
export type PivotDefinition = {
  areSubtotalsBelow?: boolean;
  captions: PivotCaptions;
  /** All the names of the source, when it was last read. */
  columnNames: readonly string[];
  columns: readonly PivotField[];
  /** From the finest one, for each column. */
  dateGroups: readonly DateGroup[];
  /** Shown where there is no record. */
  emptyValue?: CellValue;
  filters: readonly PivotField[];
  hasGrandColumn: boolean;
  hasGrandRow: boolean;
  /** Whether a row over the names of several values tells that they are values. */
  hasValuesRow?: boolean;
  /** How the groups of rows are shown: in a single column, in one column each, or beside their first row. */
  layout: 'compact' | 'outline' | 'tabular';
  /** Captions that were typed, unlike the ones that depend on the language. */
  ownCaptions?: Partial<Pick<PivotCaptions, TypedCaption>>;
  rows: readonly PivotField[];
  source: PivotSource;
  values: readonly PivotValue[];
};

/** Column of the source that makes rows, columns, or a filter. */
export type PivotField = {
  /** Shown instead of its name. */
  caption?: string;
  hasNoSubtotals?: boolean;
  isDescending?: boolean;
  name: string;
  /** Keys of its values, when the order is not the one of the values. */
  order?: readonly string[];
  /** Keys of its only values that are kept. */
  shown?: readonly string[];
};

/** Row or column of a pivot table. */
export type PivotLine = {
  /** Names of its fields and of its value: the lines that have the same ones look alike. */
  family: string;
  kind: 'grand' | 'group' | 'header' | 'item' | 'label' | 'total';
  /** Keys of the values that it is about, from the largest group. */
  path: readonly string[];
  /** Index of its value, for a column of numbers. */
  valueIndex?: number;
};

/** Name of a table or of a range, or some cells with their headers. */
export type PivotSource = { name: string } | { range: Range; sheetId: string };

export type PivotTable = {
  /** Missing when the app does not understand all of it, and leaves it as it is. */
  definition?: PivotDefinition;
  /** Rows of filters over its range, with an empty row between them. */
  filterCount: number;
  /** Whether it is no longer the one of the file. */
  isChanged?: boolean;
  /** Whether its cells still have to be written from its definition and its source. */
  isOutdated?: boolean;
  /** What the app does not understand in it, such as “calculated fields”. */
  limit?: string;
  lines: { columns: readonly PivotLine[]; rows: readonly PivotLine[] };
  /** Unique in its sheet. */
  name: string;
  /** Without its filters. */
  range: Range;
  sheetId: string;
  style?: TableStyle;
};

/** Column of the source that is calculated. */
export type PivotValue = {
  calculation: PivotCalculation;
  /** Shown instead of its name, such as “Sum of Price”. */
  caption?: string;
  format: string;
  name: string;
};

/** Caption that can have another text. */
export type TypedCaption = 'columns' | 'grandTotal' | 'rows';
