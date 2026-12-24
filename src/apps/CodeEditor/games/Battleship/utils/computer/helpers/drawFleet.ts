import { FLEET_SIZES } from '../../../constants';
import { type Ship } from '../../../interfaces';
import { type Placement, PLACEMENTS } from './placements';

export function drawFleet(random: () => number): Ship[] {
  return drawPlacements(random).map(({ ship }) => ship);
}

/** @returns The fleet with the least heat of a number of random ones. */
export function drawHiddenFleet(
  heat: number[],
  drawCount: number,
  random: () => number,
): Ship[] {
  let lowestHeat = Infinity;
  let hiddenFleet: Placement[] = [];

  for (let i = 0; i < drawCount; i++) {
    const fleet = drawPlacements(random);
    const fleetHeat = fleet
      .flatMap(({ cells }) => cells)
      .reduce((sum, cell) => sum + heat[cell], 0);

    if (fleetHeat < lowestHeat) {
      hiddenFleet = fleet;
      lowestHeat = fleetHeat;
    }
  }
  return hiddenFleet.map(({ ship }) => ship);
}

function drawPlacements(random: () => number): Placement[] {
  const usedCells = new Set<number>();

  return FLEET_SIZES.map((size) => {
    const freePlacements = (PLACEMENTS.get(size) as Placement[]).filter(
      ({ cells }) => !cells.some((cell) => usedCells.has(cell)),
    );
    const placement =
      freePlacements[Math.floor(random() * freePlacements.length)];

    placement.cells.forEach((cell) => usedCells.add(cell));
    return placement;
  });
}
