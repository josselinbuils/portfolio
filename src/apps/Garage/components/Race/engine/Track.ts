export type Point = { x: number; z: number };

/** Somewhere on the track or next to it. */
export type Spot = {
  /** From the line, in metres along the middle of the road. */
  distance: number;
  /** From the middle of the road, to the right. */
  offset: number;
};

type Step = Point & {
  /** Unit vector along the road. Its right is at (-directionZ, directionX). */
  directionX: number;
  directionZ: number;
};

/** About, in metres. */
const STEP_LENGTH = 4;
/** How far a vehicle is looked for around where it was, in steps. */
const SEARCH_RANGE = 8;

/** A closed road, cut in steps of the same length. */
export class Track {
  readonly length: number;
  readonly stepLength: number;
  readonly steps: Step[];

  constructor(corners: [number, number][]) {
    const curve = corners.flatMap((_, index) => smooth(corners, index));
    const lengths = curve.map(
      (point, index) => getGap(point, curve[(index + 1) % curve.length]).length,
    );
    const length = lengths.reduce((sum, value) => sum + value);
    const count = Math.round(length / STEP_LENGTH);
    const points: Point[] = [];
    let index = 0;
    let passed = 0;

    for (let step = 0; step < count; step++) {
      const wanted = (step * length) / count;

      while (passed + lengths[index] < wanted) {
        passed += lengths[index++];
      }
      const ratio = (wanted - passed) / lengths[index];
      const start = curve[index];
      const end = curve[(index + 1) % curve.length];

      points.push({
        x: start.x + (end.x - start.x) * ratio,
        z: start.z + (end.z - start.z) * ratio,
      });
    }
    this.length = length;
    this.stepLength = length / count;
    this.steps = points.map((point, step) => {
      const gap = getGap(points.at(step - 1)!, points[(step + 1) % count]);

      return {
        ...point,
        directionX: gap.x / gap.length,
        directionZ: gap.z / gap.length,
      };
    });
  }

  /** The heading is the angle of a vehicle that follows the road, the nose towards z without any. */
  getPlace({ distance, offset }: Spot): Point & { heading: number } {
    const position = distance / this.stepLength;
    const ratio = position - Math.floor(position);
    const start = this.getStep(Math.floor(position));
    const end = this.getStep(Math.floor(position) + 1);
    const directionX = mix(start.directionX, end.directionX, ratio);
    const directionZ = mix(start.directionZ, end.directionZ, ratio);

    return {
      heading: Math.atan2(directionX, directionZ),
      x: mix(start.x, end.x, ratio) - directionZ * offset,
      z: mix(start.z, end.z, ratio) + directionX * offset,
    };
  }

  /** Goes around as many times as needed. */
  getStep(index: number): Step {
    const { length } = this.steps;
    return this.steps[((index % length) + length) % length];
  }

  /** The distance keeps the laps of the last one, which has to be close. */
  locate({ x, z }: Point, lastDistance: number): Spot {
    const last = Math.round(lastDistance / this.stepLength);
    let best = { distance: lastDistance, offset: 0 };
    let bestGap = Infinity;

    for (
      let index = last - SEARCH_RANGE;
      index <= last + SEARCH_RANGE;
      index++
    ) {
      const step = this.getStep(index);
      const gapX = x - step.x;
      const gapZ = z - step.z;
      const gap = gapX ** 2 + gapZ ** 2;

      if (gap < bestGap) {
        bestGap = gap;
        best = {
          distance:
            index * this.stepLength +
            gapX * step.directionX +
            gapZ * step.directionZ,
          offset: gapZ * step.directionX - gapX * step.directionZ,
        };
      }
    }
    return best;
  }
}

function getGap(start: Point, end: Point): Point & { length: number } {
  const x = end.x - start.x;
  const z = end.z - start.z;

  return { length: Math.hypot(x, z), x, z };
}

function mix(start: number, end: number, ratio: number): number {
  return start + (end - start) * ratio;
}

/** A curve from a corner to the next one, through both of them. */
function smooth(corners: [number, number][], index: number): Point[] {
  const count = 24;
  const [before, start, end, after] = [-1, 0, 1, 2].map(
    (shift) => corners[(index + shift + corners.length) % corners.length],
  );

  return Array.from({ length: count }, (_, step) => {
    const ratio = step / count;
    const [x, z] = [0, 1].map(
      (axis) =>
        start[axis] +
        0.5 *
          ratio *
          (end[axis] -
            before[axis] +
            ratio *
              (2 * before[axis] -
                5 * start[axis] +
                4 * end[axis] -
                after[axis] +
                ratio *
                  (3 * (start[axis] - end[axis]) +
                    after[axis] -
                    before[axis]))),
    );
    return { x, z };
  });
}
