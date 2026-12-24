import { type Position } from '@/platform/interfaces/Position';

import { getLines } from './getLines';

const FULL = 0b111111111;

const WINNING_MASKS = getLines(3, 3).map((line) =>
  line.reduce((mask, cell) => mask | (1 << cell), 0),
);

const IS_WON = Array.from({ length: FULL + 1 }, (_, marks) =>
  WINNING_MASKS.some((mask) => (marks & mask) === mask),
);

const CELLS = Array.from({ length: FULL + 1 }, (_, marks) =>
  [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((cell) => marks & (1 << cell)),
);

/**
 * Nine grids in one, stored as bits to be played quickly. A move is the index of
 * a small grid times 9, plus the index of a cell in it.
 */
export class NestedBoard {
  /** Won or full small grids. */
  private closedGrids = 0;
  /** Marks of both players in each small grid. */
  private readonly marks = [new Uint16Array(9), new Uint16Array(9)];
  /** Small grid of the next move, -1 for any. */
  private nextGrid = -1;
  private readonly wonGrids = [0, 0];

  static toMove({ x, y }: Position<number>): number {
    const grid = Math.floor(y / 3) * 3 + Math.floor(x / 3);
    return grid * 9 + (y % 3) * 3 + (x % 3);
  }

  static toPosition(move: number): Position<number> {
    const grid = Math.floor(move / 9);
    const cell = move % 9;

    return {
      x: (grid % 3) * 3 + (cell % 3),
      y: Math.floor(grid / 3) * 3 + Math.floor(cell / 3),
    };
  }

  copy(board: NestedBoard): void {
    this.closedGrids = board.closedGrids;
    this.marks[0].set(board.marks[0]);
    this.marks[1].set(board.marks[1]);
    this.nextGrid = board.nextGrid;
    this.wonGrids[0] = board.wonGrids[0];
    this.wonGrids[1] = board.wonGrids[1];
  }

  /** @returns A move that wins the small grid to play in, -1 if none. */
  findGridWinningMove(player: number): number {
    if (this.nextGrid === -1) {
      return -1;
    }
    const marks = this.marks[player][this.nextGrid];
    const cell = this.getFreeCells(this.nextGrid).find(
      (freeCell) => IS_WON[marks | (1 << freeCell)],
    );
    return cell === undefined ? -1 : this.nextGrid * 9 + cell;
  }

  getMoves(): number[] {
    const grids =
      this.nextGrid === -1 ? CELLS[FULL & ~this.closedGrids] : [this.nextGrid];

    return grids.flatMap((grid) =>
      this.getFreeCells(grid).map((cell) => grid * 9 + cell),
    );
  }

  getRandomMove(random: () => number): number {
    let grid = this.nextGrid;

    if (grid === -1) {
      const openGrids = CELLS[FULL & ~this.closedGrids];
      grid = openGrids[Math.floor(random() * openGrids.length)];
    }
    const cells = this.getFreeCells(grid);
    return grid * 9 + cells[Math.floor(random() * cells.length)];
  }

  /** @returns The small grids of the winning line. */
  getWinningGrids(player: number): number[] {
    const winningMask = WINNING_MASKS.find(
      (mask) => (this.wonGrids[player] & mask) === mask,
    );
    return winningMask === undefined ? [] : CELLS[winningMask];
  }

  isGridWon(grid: number, player: number): boolean {
    return (this.wonGrids[player] & (1 << grid)) !== 0;
  }

  /** @returns The result of the game when it is over. */
  play(move: number, player: number): 'draw' | 'win' | undefined {
    const grid = Math.floor(move / 9);
    const cell = move % 9;

    this.marks[player][grid] |= 1 << cell;

    if (IS_WON[this.marks[player][grid]]) {
      this.closedGrids |= 1 << grid;
      this.wonGrids[player] |= 1 << grid;

      if (IS_WON[this.wonGrids[player]]) {
        return 'win';
      }
    } else if (this.getFreeCells(grid).length === 0) {
      this.closedGrids |= 1 << grid;
    }

    this.nextGrid = this.closedGrids & (1 << cell) ? -1 : cell;
    return this.closedGrids === FULL ? 'draw' : undefined;
  }

  private getFreeCells(grid: number): number[] {
    return CELLS[FULL & ~(this.marks[0][grid] | this.marks[1][grid])];
  }
}
