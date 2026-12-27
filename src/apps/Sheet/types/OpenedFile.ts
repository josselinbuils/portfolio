import { type TableStyle } from './TableStyle';
import { type Workbook } from './Workbook';

export type FilePart = {
  crc: number;
  data: Uint8Array<ArrayBuffer>;
  isDeflated: boolean;
  size: number;
};

/** The file as it was opened, to write back all that the app does not know. */
export type OpenedFile = {
  /** Its name then has to end with .xlsm. */
  hasMacros?: boolean;
  /** By sheet, only for the ones that have limits. */
  limits?: ReadonlyMap<string, SheetLimits>;
  /** Of the pivot tables that are added. */
  newPivotStyle?: TableStyle;
  /** Parts of the xlsx file by path, still compressed as they were. */
  parts: ReadonlyMap<string, FilePart>;
  /** Content of the parts when the file was opened. */
  workbook: Workbook;
};

/** Why something cannot be done without damaging the file, as a sentence for the visitor. */
export type SheetLimits = {
  /** Copy the sheet. */
  duplicate?: string;
  remove?: string;
  /** Add or remove rows and columns. */
  structure?: string;
};
