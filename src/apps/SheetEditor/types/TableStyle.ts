import { type Border, type CellStyle } from './CellStyle';

/** What a table changes in its cells, under their own style. */
export type TableStyle = {
  firstColumn?: PartStyle;
  firstRowStripe?: PartStyle;
  /** Missing if the table does not show its headers. */
  headerRow?: PartStyle;
  /** Between its rows. */
  horizontal?: Border;
  lastColumn?: PartStyle;
  secondRowStripe?: PartStyle;
  totalRow?: PartStyle;
  /** Between its columns. */
  vertical?: Border;
  /** The borders are around the table. */
  wholeTable?: PartStyle;
};

type PartStyle = Partial<CellStyle>;
