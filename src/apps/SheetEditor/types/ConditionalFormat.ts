import { type CellStyle } from './CellStyle';
import { type Range } from './Workbook';

/** By priority: all the ones that apply are shown, and the first ones win. */
export type ConditionalFormat = {
  ranges: readonly Range[];
  rule: ConditionalRule;
  /** Whether the next ones are ignored where this one applies. */
  stopsNext?: boolean;
};

/** Only the ones that the app can show, the others stay in the file. */
export type ConditionalRule =
  | {
      /** Relative to the top left cell of the first range. */
      formula: string;
      style: Partial<CellStyle>;
      type: 'formula';
    }
  | {
      color: string;
      hidesValue: boolean;
      type: 'dataBar';
    }
  | {
      hidesValue: boolean;
      isReversed: boolean;
      /** Such as 3Arrows. */
      name: string;
      /** One for each icon, from the lowest values. */
      points: (ScalePoint & { isExcluded: boolean })[];
      type: 'iconSet';
    }
  | { points: (ScalePoint & { color: string })[]; type: 'colorScale' };

/** Value that is compared with the ones of the cells. */
export type ScalePoint = {
  /** In place of the value, for a number. */
  formula?: string;
  type: 'max' | 'min' | 'number' | 'percent' | 'percentile';
  value?: number;
};
