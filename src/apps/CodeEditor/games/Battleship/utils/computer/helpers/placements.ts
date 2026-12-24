import { FLEET_SIZES, SEA_SIZE } from '../../../constants';
import { type Ship } from '../../../interfaces';

export type Placement = { cells: number[]; ship: Ship };

/** Every place of a ship in the grid, by size. */
export const PLACEMENTS = new Map(
  [...new Set(FLEET_SIZES)].map((size) => [size, getPlacements(size)]),
);

/** Odds to find a ship of a random fleet in a cell. */
export const SHIP_LIKELIHOOD = Array.from(
  { length: SEA_SIZE ** 2 },
  (_, cell) =>
    FLEET_SIZES.reduce((likelihood, size) => {
      const placements = PLACEMENTS.get(size) as Placement[];
      const { length } = placements.filter(({ cells }) => cells.includes(cell));

      return likelihood + length / placements.length;
    }, 0),
);

function getPlacements(size: number): Placement[] {
  return Array.from({ length: SEA_SIZE ** 2 }, (_, cell) => cell).flatMap(
    (cell) => {
      const x = cell % SEA_SIZE;
      const y = Math.floor(cell / SEA_SIZE);

      return [false, true]
        .filter((vertical) => (vertical ? y : x) + size <= SEA_SIZE)
        .map((vertical) => ({
          cells: Array.from(
            { length: size },
            (_, index) => cell + index * (vertical ? SEA_SIZE : 1),
          ),
          ship: { size, vertical, x, y },
        }));
    },
  );
}
