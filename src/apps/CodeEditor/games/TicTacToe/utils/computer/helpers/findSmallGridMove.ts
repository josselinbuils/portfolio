import { type Position } from '@/platform/interfaces/Position';

import { getLines } from '../../getLines';

const LINES = getLines(3, 3);
const CENTER_AND_CORNERS = [4, 0, 2, 6, 8];

/** Cells of a 3×3 grid: 1 for the player to play, -1 for the other one. */
type Cells = (-1 | 0 | 1)[];

/** @returns The cell which completes a line, else blocks one, else any cell. */
export function findBlockingMove(
  history: Position<number>[],
  random: () => number,
): Position<number> {
  const cells = getCells(history);

  return toPosition(
    findCompletingCell(cells, 1) ??
      findCompletingCell(cells, -1) ??
      pick(getFreeCells(cells), random),
  );
}

/** @returns One of the cells with the best result if both play perfectly. */
export function findPerfectMove(
  history: Position<number>[],
  random: () => number,
): Position<number> {
  if (history.length === 0) {
    return toPosition(pick(CENTER_AND_CORNERS, random));
  }
  const cells = getCells(history);
  const values = getFreeCells(cells).map((cell) => ({
    cell,
    value: getCellValue(cells, cell, 1),
  }));
  const bestValue = Math.max(...values.map(({ value }) => value));

  return toPosition(
    pick(
      values.filter(({ value }) => value === bestValue),
      random,
    ).cell,
  );
}

function findCompletingCell(cells: Cells, player: -1 | 1): number | undefined {
  return LINES.map((line) => ({
    free: line.filter((cell) => cells[cell] === 0),
    marks: line.filter((cell) => cells[cell] === player),
  })).find(({ free, marks }) => free.length === 1 && marks.length === 2)
    ?.free[0];
}

function getCells(history: Position<number>[]): Cells {
  const cells: Cells = Array(9).fill(0);

  history.forEach(({ x, y }, index) => {
    cells[y * 3 + x] = index % 2 === history.length % 2 ? 1 : -1;
  });
  return cells;
}

/** @returns A value for this player, closer to 0 as the end is further. */
function getCellValue(cells: Cells, cell: number, player: -1 | 1): number {
  cells[cell] = player;

  const isWon = LINES.some((line) => line.every((c) => cells[c] === player));
  const otherPlayer = player === 1 ? -1 : 1;
  const value = isWon
    ? 10
    : -0.9 *
      Math.max(
        ...getFreeCells(cells).map((freeCell) =>
          getCellValue(cells, freeCell, otherPlayer),
        ),
      );

  cells[cell] = 0;
  return Number.isFinite(value) ? value : 0;
}

function getFreeCells(cells: Cells): number[] {
  return cells.flatMap((mark, cell) => (mark === 0 ? [cell] : []));
}

function pick<T>(items: T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

function toPosition(cell: number): Position<number> {
  return { x: cell % 3, y: Math.floor(cell / 3) };
}
