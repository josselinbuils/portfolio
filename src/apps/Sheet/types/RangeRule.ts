import { type Range } from './Workbook';

/** What a sheet asks of some of its cells. */
export type RangeRule<T> = {
  /** Place among the ones that its sheet has in the file, until it is changed. */
  origin?: number;
  ranges: readonly Range[];
  rule: T;
};
