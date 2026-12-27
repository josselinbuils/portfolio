/** How a file asks for a sheet to be printed. */
export type PrintSettings = {
  /** Lines before which a page starts, as they are in the file. */
  breaks: { columns: readonly number[]; rows: readonly number[] };
  /** Most pages that it can take in each direction, 0 for any number. */
  fit?: { height: number; width: number };
  hasGridLines: boolean;
  isCentered: { horizontally: boolean; vertically: boolean };
  /** Whether the pages beside one another come before the ones below. */
  isOverFirst: boolean;
  /** In inches. */
  margins: { bottom: number; left: number; right: number; top: number };
  orientation?: 'landscape' | 'portrait';
  /** Code of the format. */
  paper?: number;
  scale?: number;
};
