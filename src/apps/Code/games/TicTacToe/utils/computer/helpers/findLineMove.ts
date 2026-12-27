import { type Position } from '@/platform/interfaces/Position';

import { type Rules } from '../../../interfaces';
import { getLines } from '../../getLines';

const NEIGHBOR_DISTANCE = 2;
const WIN = 1e7;
const WINNING_CELL = 1e6;
const BLOCKING_CELL = 1e5;

/** Value of a line by number of marks, for each number of marks to align. */
const LINE_VALUES: Record<number, number[]> = {
  4: [0, 1, 10, 80],
  5: [0, 1, 8, 60, 400],
};

export type LineSearchOptions = {
  depth: number;
  /** Upper bound of the random value added to each move. */
  noise: number;
  random: () => number;
  /** Number of cells considered for each move. */
  width: number;
};

/** Looks for a move on a large grid. Players are 1 and -1. */
class LineSearch {
  private readonly cells: Int8Array;
  private readonly inARow: number;
  private readonly lines: number[][];
  /** Indexes of the lines going through each cell. */
  private readonly linesByCell: number[][];
  private markCount = 0;
  /** Number of marks of both players in each line. */
  private readonly marks: Record<-1 | 1, Uint8Array>;
  private readonly neighbors: number[][];
  private score = 0;
  private readonly size: number;
  private readonly values: number[];

  constructor(size: number, inARow: number) {
    const cells = Array.from({ length: size * size }, (_, cell) => cell);

    this.cells = new Int8Array(size * size);
    this.inARow = inARow;
    this.lines = getLines(size, inARow);
    this.linesByCell = cells.map((cell) =>
      this.lines.flatMap((line, index) => (line.includes(cell) ? [index] : [])),
    );
    this.marks = {
      [-1]: new Uint8Array(this.lines.length),
      1: new Uint8Array(this.lines.length),
    };
    this.neighbors = cells.map((cell) =>
      cells.filter(
        (other) =>
          other !== cell &&
          Math.abs((other % size) - (cell % size)) <= NEIGHBOR_DISTANCE &&
          Math.abs(Math.floor(other / size) - Math.floor(cell / size)) <=
            NEIGHBOR_DISTANCE,
      ),
    );
    this.size = size;
    this.values = LINE_VALUES[inARow];
  }

  /** @returns The best cell found for the player 1. */
  findBestCell({ depth, noise, random, width }: LineSearchOptions): number {
    let bestCell = -1;
    let bestValue = -Infinity;

    for (const cell of this.getCandidates(1, width)) {
      const value =
        (this.play(cell, 1)
          ? WIN
          : -this.search(-1, depth - 1, width, -Infinity, -bestValue + noise)) +
        random() * noise;

      this.undo(cell);

      if (value > bestValue) {
        bestCell = cell;
        bestValue = value;
      }
    }
    return bestCell;
  }

  /** @returns Whether the move wins the game. */
  play(cell: number, player: -1 | 1): boolean {
    let isWon = false;

    for (const line of this.linesByCell[cell]) {
      this.score -= this.getLineScore(line);
      this.marks[player][line]++;
      this.score += this.getLineScore(line);
      isWon ||= this.marks[player][line] === this.inARow;
    }
    this.cells[cell] = player;
    this.markCount++;
    return isWon;
  }

  /** @returns The most useful cells for a player, best first. */
  private getCandidates(player: -1 | 1, width: number): number[] {
    if (this.markCount === 0) {
      const middle = Math.floor(this.size / 2);
      return [middle * this.size + middle];
    }

    const candidates: { cell: number; value: number }[] = [];

    this.cells.forEach((mark, cell) => {
      if (
        mark === 0 &&
        this.neighbors[cell].some((neighbor) => this.cells[neighbor] !== 0)
      ) {
        candidates.push({ cell, value: this.getCellValue(cell, player) });
      }
    });
    candidates.sort((a, b) => b.value - a.value);

    return candidates
      .slice(0, candidates[0]?.value >= BLOCKING_CELL ? 1 : width)
      .map(({ cell }) => cell);
  }

  /** @returns What a cell brings to a player and takes from the other one. */
  private getCellValue(cell: number, player: -1 | 1): number {
    const { inARow, marks, values } = this;
    let value = 0;

    for (const line of this.linesByCell[cell]) {
      const mine = marks[player][line];
      const theirs = marks[player === 1 ? -1 : 1][line];

      if (theirs === 0) {
        value +=
          mine === inARow - 1
            ? WINNING_CELL
            : (values[mine + 1] - values[mine]) * 1.1;
      }
      if (mine === 0) {
        value +=
          theirs === inARow - 1
            ? BLOCKING_CELL
            : values[theirs + 1] - values[theirs];
      }
    }
    return value;
  }

  /** @returns The value of a line for the player 1, 0 once shared or won. */
  private getLineScore(line: number): number {
    const mine = this.marks[1][line];
    const theirs = this.marks[-1][line];

    return mine > 0 && theirs > 0
      ? 0
      : (this.values[mine] ?? 0) - (this.values[theirs] ?? 0);
  }

  /** @returns The value of the grid for a player. */
  private search(
    player: -1 | 1,
    depth: number,
    width: number,
    alpha: number,
    beta: number,
  ): number {
    if (this.markCount === this.cells.length) {
      return 0;
    }
    if (depth === 0) {
      return player * this.score;
    }

    let bestValue = -Infinity;

    for (const cell of this.getCandidates(player, width)) {
      const value = this.play(cell, player)
        ? WIN + depth
        : -this.search(
            player === 1 ? -1 : 1,
            depth - 1,
            width,
            -beta,
            -Math.max(alpha, bestValue),
          );

      this.undo(cell);
      bestValue = Math.max(bestValue, value);

      if (bestValue >= beta) {
        break;
      }
    }
    return bestValue;
  }

  private undo(cell: number): void {
    const player = this.cells[cell] as -1 | 1;

    for (const line of this.linesByCell[cell]) {
      this.score -= this.getLineScore(line);
      this.marks[player][line]--;
      this.score += this.getLineScore(line);
    }
    this.cells[cell] = 0;
    this.markCount--;
  }
}

/** @returns The move found for the next player. */
export function findLineMove(
  { inARow, size }: Rules,
  history: Position<number>[],
  options: LineSearchOptions,
): Position<number> {
  const search = new LineSearch(size, inARow);

  history.forEach(({ x, y }, index) =>
    search.play(y * size + x, index % 2 === history.length % 2 ? 1 : -1),
  );
  const cell = search.findBestCell(options);
  return { x: cell % size, y: Math.floor(cell / size) };
}
