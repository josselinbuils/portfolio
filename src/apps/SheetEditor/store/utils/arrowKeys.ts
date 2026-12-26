import { type Direction } from '../selectionActions';

export const ARROW_DIRECTIONS: Record<string, Direction | undefined> = {
  ArrowDown: { columns: 0, rows: 1 },
  ArrowLeft: { columns: -1, rows: 0 },
  ArrowRight: { columns: 1, rows: 0 },
  ArrowUp: { columns: 0, rows: -1 },
};
