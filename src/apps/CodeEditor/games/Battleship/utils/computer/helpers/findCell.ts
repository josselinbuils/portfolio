import { SEA_SIZE } from '../../../constants';
import { type Mark } from '../../../interfaces';
import { type Placement, PLACEMENTS } from './placements';

/** How much more a place is worth for each hit it explains. */
const HIT_WEIGHT = 50;

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Shoots around any hit, at random otherwise. */
export function findCellAroundHits(
  marks: Mark[],
  random: () => number,
): number {
  return (
    draw(getCellsAroundHits(marks), random) ??
    (draw(getFreeCells(marks), random) as number)
  );
}

/** Follows the hits in a line, else one of two cells of the grid. */
export function findCellInLine(marks: Mark[], random: () => number): number {
  const freeCells = getFreeCells(marks);

  return (
    draw(getCellsInLine(marks), random) ??
    draw(getCellsAroundHits(marks), random) ??
    draw(
      freeCells.filter(
        (cell) => (cell + Math.floor(cell / SEA_SIZE)) % 2 === 0,
      ),
      random,
    ) ??
    (draw(freeCells, random) as number)
  );
}

/** Counts, for each cell, the places of the ships that explain the marks. */
export function findMostLikelyCell(
  { marks, sizes }: { marks: Mark[]; sizes: number[] },
  random: () => number,
  heat?: number[],
): number {
  const hasHit = marks.includes('hit');
  const weights = marks.map(() => 0);

  for (const size of sizes) {
    for (const { cells } of PLACEMENTS.get(size) as Placement[]) {
      const hitCount = cells.filter((cell) => marks[cell] === 'hit').length;
      const isPossible = cells.every(
        (cell) => marks[cell] === '' || marks[cell] === 'hit',
      );

      if (isPossible && (hitCount > 0 || !hasHit)) {
        const weight = cells.reduce(
          (product, cell) => product * (heat?.[cell] ?? 1),
          HIT_WEIGHT ** hitCount,
        );
        cells.forEach((cell) => {
          weights[cell] += weight;
        });
      }
    }
  }
  const freeCells = getFreeCells(marks);
  const bestWeight = Math.max(...freeCells.map((cell) => weights[cell]));

  return draw(
    freeCells.filter((cell) => weights[cell] === bestWeight),
    random,
  ) as number;
}

function draw(cells: number[], random: () => number): number | undefined {
  return cells.at(Math.floor(random() * cells.length));
}

function getCellsAroundHits(marks: Mark[]): number[] {
  return getHits(marks).flatMap((cell) =>
    STEPS.map((step) => getNextCell(cell, step)).filter(
      (nextCell) => marks[nextCell] === '',
    ),
  );
}

/** @returns The free cells at both ends of the hits side by side. */
function getCellsInLine(marks: Mark[]): number[] {
  return getHits(marks).flatMap((cell) =>
    STEPS.flatMap((step) => {
      let nextCell = getNextCell(cell, step);

      if (marks[nextCell] !== 'hit') {
        return [];
      }
      while (marks[nextCell] === 'hit') {
        nextCell = getNextCell(nextCell, step);
      }
      return marks[nextCell] === '' ? [nextCell] : [];
    }),
  );
}

function getFreeCells(marks: Mark[]): number[] {
  return marks.flatMap((mark, cell) => (mark === '' ? [cell] : []));
}

function getHits(marks: Mark[]): number[] {
  return marks.flatMap((mark, cell) => (mark === 'hit' ? [cell] : []));
}

/** @returns An impossible cell outside of the grid. */
function getNextCell(cell: number, [stepX, stepY]: number[]): number {
  const x = (cell % SEA_SIZE) + stepX;

  return x < 0 || x >= SEA_SIZE ? -1 : cell + stepX + stepY * SEA_SIZE;
}
