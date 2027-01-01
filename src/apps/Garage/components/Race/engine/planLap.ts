import { type Figures, getDrag, getPush, GRAVITY } from './figures';
import { normaliseAngle } from './normaliseAngle';
import { type Track } from './Track';

/** How to drive a lap as fast as a vehicle can, at each step of the track. */
export type LapPlan = {
  /** In seconds. */
  duration: number;
  /** From the middle of the road, to the right. */
  offsets: number[];
  speeds: number[];
  /** Between each step and the next one, in metres. */
  strides: number[];
};

const ROUNDS = 1500;

export function planLap(
  track: Track,
  offsets: number[],
  figures: Figures,
): LapPlan {
  const count = offsets.length;
  const path = track.steps.map(({ directionX, directionZ, x, z }, index) => ({
    x: x - directionZ * offsets[index],
    z: z + directionX * offsets[index],
  }));
  const strides = path.map((point, index) => {
    const next = path[(index + 1) % count];
    return Math.hypot(next.x - point.x, next.z - point.z);
  });
  const maxForce = figures.grip * GRAVITY;
  const curvatures = path.map((point, index) => {
    const before = path[(index - 1 + count) % count];
    const after = path[(index + 1) % count];
    const turn =
      Math.atan2(after.x - point.x, after.z - point.z) -
      Math.atan2(point.x - before.x, point.z - before.z);

    return Math.abs(normaliseAngle(turn)) / strides[index];
  });
  const speeds = curvatures.map((curvature) =>
    Math.min(Math.sqrt(maxForce / Math.max(curvature, 1e-4)), figures.topSpeed),
  );
  /** What the tyres have left once they turn. */
  const getSpareForce = (index: number, speed: number) =>
    Math.sqrt(
      Math.max(maxForce ** 2 - (speed ** 2 * curvatures[index]) ** 2, 0),
    );

  // Twice, for the end of the lap to go with its start
  for (let index = 2 * count - 1; index >= 0; index--) {
    const here = index % count;
    const next = (index + 1) % count;

    speeds[here] = Math.min(
      speeds[here],
      Math.sqrt(
        speeds[next] ** 2 +
          2 * strides[here] * getSpareForce(next, speeds[next]),
      ),
    );
  }
  for (let index = 0; index < 2 * count; index++) {
    const here = index % count;
    const next = (index + 1) % count;
    const push =
      Math.min(
        getPush(figures, speeds[here]),
        getSpareForce(here, speeds[here]),
      ) - getDrag(figures, speeds[here]);

    speeds[next] = Math.min(
      speeds[next],
      Math.sqrt(Math.max(speeds[here] ** 2 + 2 * strides[here] * push, 1)),
    );
  }
  return {
    duration: strides.reduce(
      (sum, stride, index) => sum + stride / speeds[index],
      0,
    ),
    offsets,
    speeds,
    strides,
  };
}

/** The smoothest path of the road: it cuts the corners. */
export function planOffsets(track: Track, maxOffset: number): number[] {
  const { steps } = track;
  const count = steps.length;
  const offsets = steps.map(() => 0);
  const path = steps.map(({ x, z }) => ({ x, z }));

  for (let round = 0; round < ROUNDS; round++) {
    for (let index = 0; index < count; index++) {
      const { directionX, directionZ, x, z } = steps[index];
      const [before2, before, after, after2] = [-2, -1, 1, 2].map(
        (shift) => path[(index + shift + count) % count],
      );
      const wantedX = (4 * (before.x + after.x) - before2.x - after2.x) / 6 - x;
      const wantedZ = (4 * (before.z + after.z) - before2.z - after2.z) / 6 - z;
      const offset = Math.min(
        Math.max(wantedZ * directionX - wantedX * directionZ, -maxOffset),
        maxOffset,
      );
      offsets[index] = offset;
      path[index] = { x: x - directionZ * offset, z: z + directionX * offset };
    }
  }
  return offsets;
}
