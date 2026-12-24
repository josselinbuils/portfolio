export type Rules = {
  inARow: number;
  /** Nine grids of 3×3, where a move chooses the grid of the next one. */
  nested?: boolean;
  size: number;
};
