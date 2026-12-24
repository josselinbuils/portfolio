import { FLEET_SIZES, SEA_SIZE } from '../../constants';
import { type Mark, type Memory, type Move } from '../../interfaces';
import { drawFleet, drawHiddenFleet } from './helpers/drawFleet';
import {
  findCellAroundHits,
  findCellInLine,
  findMostLikelyCell,
} from './helpers/findCell';
import { SHIP_LIKELIHOOD } from './helpers/placements';

/** Only what a player can know. */
export type ComputerMoveRequest = {
  isPlacing: boolean;
  levelId: number;
  /** Results of the shots of the computer. */
  marks: Mark[];
  memory: Memory;
  /** Sizes of the ships still to find. */
  sizes: number[];
};

/** Number of shots in a cell that count as much as what is known before. */
const PRIOR_SHOT_COUNT = 3;
const SHIP_RATIO =
  FLEET_SIZES.reduce((sum, size) => sum + size, 0) / SEA_SIZE ** 2;

export function getComputerMove(
  { isPlacing, levelId, marks, memory, sizes }: ComputerMoveRequest,
  random: () => number,
): Move {
  if (isPlacing) {
    if (levelId === 4) {
      return drawHiddenFleet(SHIP_LIKELIHOOD, 200, random);
    }
    return levelId === 5 && memory.gameCount > 0
      ? drawHiddenFleet(memory.earliness, 50, random)
      : drawFleet(random);
  }
  const cell = findCell({ levelId, marks, memory, sizes }, random);

  return { x: cell % SEA_SIZE, y: Math.floor(cell / SEA_SIZE) };
}

function findCell(
  {
    levelId,
    marks,
    memory: { hits, shots },
    sizes,
  }: Omit<ComputerMoveRequest, 'isPlacing'>,
  random: () => number,
): number {
  switch (levelId) {
    case 1:
      return findCellAroundHits(marks, random);
    case 2:
      return findCellInLine(marks, random);
    case 5:
      return findMostLikelyCell(
        { marks, sizes },
        random,
        hits.map(
          (hitCount, cell) =>
            (hitCount / SHIP_RATIO + PRIOR_SHOT_COUNT) /
            (shots[cell] + PRIOR_SHOT_COUNT),
        ),
      );
    default:
      return findMostLikelyCell({ marks, sizes }, random);
  }
}
