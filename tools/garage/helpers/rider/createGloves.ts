import { Box3, Vector3 } from 'three';

import { type Shape } from './Cloth';
import { type Skeleton } from './createSkeleton';
import {
  createBand,
  createLoft,
  intersect,
  mirror,
  type Section,
  unite,
} from './fields';

/** Of each finger, compared to the longest one. */
const FINGERS = [0.97, 1.04, 1, 0.88];
const FINGER_WIDTH = 0.022;

/** Closed on the grips. They cover the arms up to a distance from the wrists. */
export function createGloves(
  { elbow, hand, wrist }: Skeleton,
  cuff: number,
): Shape {
  const round = (
    radius: number,
    ...offsets: [number, number, number]
  ): Section => ({
    at: hand(...offsets).toArray(),
    front: radius,
    side: radius,
  });
  const fingers = FINGERS.map((length, index) => {
    const out = (index - 1.5) * FINGER_WIDTH;

    return createLoft([
      round(0.0095, out, 0.004, -0.032),
      round(0.0105, out, 0.026 * length, -0.026),
      round(0.0112, out, 0.041 * length, -0.002),
      round(0.0118, out, 0.036 * length, 0.022),
      round(0.0122, 0.95 * out, 0.012, 0.037),
    ]);
  });
  const thumb = createLoft([
    round(0.0105, -0.026, 0.006, -0.03),
    round(0.012, -0.05, -0.008, -0.026),
    round(0.0145, -0.048, -0.032, -0.002),
    round(0.016, -0.03, -0.052, 0.02),
  ]);
  const palm = createLoft([
    { at: hand(0, 0.022, 0.035).toArray(), front: 0.013, side: 0.042 },
    { at: hand(-0.001, -0.005, 0.038).toArray(), front: 0.017, side: 0.044 },
    { at: hand(-0.003, -0.036, 0.034).toArray(), front: 0.021, side: 0.041 },
    { at: hand(-0.004, -0.066, 0.03).toArray(), front: 0.023, side: 0.033 },
  ]);
  const arm = elbow.clone().sub(wrist).normalize();
  const onArm = (distance: number) =>
    wrist.clone().addScaledVector(arm, distance).toArray();
  const sleeve = createLoft([
    { at: onArm(-0.02), front: 0.025, side: 0.033 },
    { at: onArm(0.02), front: 0.03, side: 0.034 },
    { at: onArm(0.06), front: 0.041, side: 0.045 },
    { at: onArm(0.11), front: 0.05, side: 0.054 },
  ]);
  const end = createBand(wrist, arm, -1, cuff);
  const middle = hand(0, 0, 0);

  return {
    box: new Box3(
      new Vector3(-0.5, middle.y - 0.12, middle.z - 0.22),
      new Vector3(0.5, middle.y + 0.18, middle.z + 0.12),
    ),
    field: mirror((x, y, z) => {
      const back = unite(
        palm(x, y, z),
        intersect(sleeve(x, y, z), end(x, y, z), 0.006),
        0.02,
      );
      const front = Math.min(...fingers.map((finger) => finger(x, y, z)));

      return unite(unite(back, front, 0.008), thumb(x, y, z), 0.01);
    }),
  };
}
