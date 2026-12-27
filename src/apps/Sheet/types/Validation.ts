import { type ComparisonOperator } from './ConditionalFormat';
import { type RangeRule } from './RangeRule';

export type Validation = RangeRule<ValidationRule>;

/** What can be typed in some cells. Its formulas are written for the top left cell of the first range. */
export type ValidationRule = {
  /** What the file says when a value is refused. */
  error?: string;
  /** The values of a list, or what the ones of the cells are compared with. */
  formulas: readonly string[];
  /** Whether the cell has a button that opens its list. */
  hasArrow: boolean;
  /** Whether the other values are refused. */
  isStrict: boolean;
  operator: ComparisonOperator;
  type: ValidationType;
};

/** Same names as in the files. */
export type ValidationType =
  | 'custom'
  | 'date'
  | 'decimal'
  | 'list'
  | 'none'
  | 'textLength'
  | 'time'
  | 'whole';
