/** Parts of a date, from the year to the smallest one that counts. */
export type DateGroup = {
  day?: number;
  hour?: number;
  minute?: number;
  month?: number;
  second?: number;
  year: number;
};

export type FilterColumn = {
  criterion?: FilterCriterion;
  /** Whether its header has no button. */
  hasNoButton?: boolean;
};

/** By place in the list, from 0. */
export type FilterColumns = ReadonlyMap<number, FilterColumn>;

export type FilterComparison = {
  operator: FilterOperator;
  /** As in the files: with wildcards for a text, and the number of a date. */
  value: string;
};

/** What the rows that stay visible have in a column. */
export type FilterCriterion =
  | {
      /** One or two. */
      comparisons: readonly FilterComparison[];
      /** Whether one of them is not enough. */
      needsAll: boolean;
      type: 'comparisons';
    }
  | {
      dates: readonly DateGroup[];
      hasBlanks: boolean;
      /** As the cells show them in English. */
      texts: readonly string[];
      type: 'values';
    }
  /** Such as a color. It stays in the file. */
  | { type: 'unknown' };

export type FilterOperator =
  | 'equal'
  | 'greaterThan'
  | 'greaterThanOrEqual'
  | 'lessThan'
  | 'lessThanOrEqual'
  | 'notEqual';
