import { type CellStyle } from './CellStyle';
import { type FilterOperator } from './Filter';
import { type RangeRule } from './RangeRule';

export type ComparisonOperator = 'between' | 'notBetween' | FilterOperator;

/** By priority: all the ones that apply are shown, and the first ones win. */
export type ConditionalFormat = RangeRule<ConditionalRule> & {
  /** Whether the next ones are ignored where this one applies. */
  stopsNext?: boolean;
};

/** Its formulas are written for the top left cell of the first range. */
export type ConditionalRule =
  | {
      color: string;
      /** Whether the file sets where the bars start and end, which is not shown here. */
      hasLimits?: boolean;
      hidesValue: boolean;
      type: 'dataBar';
    }
  | {
      count: number;
      isBottom: boolean;
      isPercent: boolean;
      style: Partial<CellStyle>;
      type: 'rank';
    }
  | {
      formula: string;
      /** Name of a kind of the file, which the app shows but cannot change. */
      label?: string;
      style: Partial<CellStyle>;
      type: 'formula';
    }
  | {
      /** One, or two for the operators about an interval. */
      formulas: readonly string[];
      operator: ComparisonOperator;
      style: Partial<CellStyle>;
      type: 'comparison';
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
  | { isUnique: boolean; style: Partial<CellStyle>; type: 'duplicates' }
  | {
      operator: TextOperator;
      style: Partial<CellStyle>;
      text: string;
      type: 'text';
    }
  | {
      points: readonly (ScalePoint & { color: string })[];
      type: 'colorScale';
    }
  /** It only stays in the file. */
  | { type: 'unknown' };

/** Value that is compared with the ones of the cells. */
export type ScalePoint = {
  /** In place of the value, for a number. */
  formula?: string;
  type: 'max' | 'min' | 'number' | 'percent' | 'percentile';
  value?: number;
};

/** Same names as in the files. */
export type TextOperator =
  'beginsWith' | 'containsText' | 'endsWith' | 'notContainsText';
