import { CIRCUIT } from '../engine/circuit';

export type Turn = {
  /** From the line, in metres. */
  end: number;
  isToTheRight: boolean;
  start: number;
};

/** The parts of the track that turn more than a circle of this radius, in metres. */
export function findTurns(radius: number): Turn[] {
  const { stepLength, steps } = CIRCUIT;
  const sides = steps.map(({ directionX, directionZ }, index) => {
    const next = CIRCUIT.getStep(index + 1);
    const turn = directionX * next.directionZ - directionZ * next.directionX;

    return Math.abs(turn) > stepLength / radius ? Math.sign(turn) : 0;
  });

  return sides.flatMap((side, start) => {
    if (side === 0 || sides.at(start - 1) === side) {
      return [];
    }
    let end = start;

    while (sides[end % steps.length] === side) {
      end++;
    }
    return [
      {
        end: end * stepLength,
        isToTheRight: side > 0,
        start: start * stepLength,
      },
    ];
  });
}
