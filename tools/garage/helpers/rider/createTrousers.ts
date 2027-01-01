import { Box3, Vector3 } from 'three';

import { type Shape } from './Cloth';
import { type Skeleton } from './createSkeleton';
import {
  crease,
  createBand,
  createCreases,
  createEllipsoid,
  createLoft,
  type Field,
  intersect,
  mirror,
  type Point,
  unite,
} from './fields';

/** What a jacket also covers. */
export function createHips({ pelvis, spine }: Skeleton): Field {
  const { y, z } = pelvis;
  const middle = createLoft([
    { at: [0, y - 0.06, z], back: 0.11, front: 0.1, side: 0.15 },
    { at: [0, y + 0.01, z], back: 0.125, front: 0.105, side: 0.168 },
    {
      at: pelvis.clone().addScaledVector(spine, 0.11).toArray(),
      back: 0.1,
      front: 0.1,
      side: 0.15,
    },
  ]);
  const bottom = mirror(
    createEllipsoid([0.078, y - 0.02, z - 0.055], [0.098, 0.1, 0.105]),
  );
  const between = createEllipsoid([0, y - 0.02, z - 0.055], [0.14, 0.1, 0.106]);

  return (...point) =>
    unite(
      middle(...point),
      unite(bottom(...point), between(...point), 0.03),
      0.04,
    );
}

export function createTrousers(
  skeleton: Skeleton,
  {
    hem,
    loose,
    opening,
  }: {
    /** Where the legs end, from the ankle. */
    hem: number;
    /** From the skin. */
    loose: number;
    /** Half of the width of the legs there. */
    opening: number;
  },
): Shape {
  const { ankle, hip, knee } = skeleton;
  const between = (
    from: Vector3,
    to: Vector3,
    ratio: number,
    up = 0,
  ): Point => {
    const { x, y, z } = from.clone().lerp(to, ratio);
    return [x, y + up, z];
  };
  const thigh = createLoft([
    { at: knee.toArray(), front: 0.056 + loose, side: 0.056 + loose },
    {
      at: between(knee, hip, 0.14),
      back: 0.057 + loose,
      front: 0.061 + loose,
      side: 0.059 + loose,
    },
    {
      at: between(knee, hip, 0.5),
      back: 0.073 + loose,
      front: 0.074 + loose,
      side: 0.07 + loose,
    },
    {
      at: between(knee, hip, 0.85, -0.005),
      back: 0.088,
      front: 0.083 + loose,
      side: 0.085 + loose,
    },
    {
      at: between(knee, hip, 1, -0.01),
      back: 0.09,
      front: 0.085,
      side: 0.088,
    },
  ]);
  const shank = createLoft([
    { at: between(ankle, knee, -0.05), front: opening, side: opening },
    {
      at: between(ankle, knee, 0.2),
      back: 0.05 + loose,
      front: 0.045 + loose,
      side: 0.047 + loose,
    },
    {
      at: between(ankle, knee, 0.65),
      back: 0.068 + loose,
      front: 0.048 + loose,
      side: 0.058 + loose,
    },
    {
      at: between(ankle, knee, 0.9),
      back: 0.058 + loose,
      front: 0.052 + loose,
      side: 0.056 + loose,
    },
    { at: knee.toArray(), front: 0.055 + loose, side: 0.056 + loose },
  ]);
  const shankAxis = knee.clone().sub(ankle).normalize();
  const thighAxis = knee.clone().sub(hip).normalize();
  const end = createBand(ankle, shankAxis, hem, 1);
  const hips = createHips(skeleton);
  const leg = mirror((x, y, z) =>
    unite(thigh(x, y, z), intersect(shank(x, y, z), end(x, y, z), 0.006), 0.03),
  );
  const kneeBack = knee
    .clone()
    .addScaledVector(thighAxis, -0.06)
    .addScaledVector(shankAxis, -0.06);

  return {
    box: new Box3(new Vector3(-0.4, 0.3, -0.7), new Vector3(0.4, 1.2, 0.2)),
    field: crease(
      (x, y, z) => unite(hips(x, y, z), leg(x, y, z), 0.04),
      [
        createCreases(
          kneeBack.toArray(),
          thighAxis.clone().add(shankAxis).toArray(),
          { depth: 0.014 + loose / 2, range: 0.14, spacing: 0.042 },
        ),
        // Where the legs start
        createCreases(between(hip, knee, 0.16, 0.07), [0.35, 0.3, 1], {
          depth: 0.014,
          range: 0.15,
          spacing: 0.045,
        }),
        createCreases(between(ankle, knee, 0.16), shankAxis.toArray(), {
          depth: 0.008 + loose,
          range: 0.13,
          spacing: 0.038,
        }),
        createCreases(between(hip, knee, 0.5, -0.03), [0.2, 0.9, 0.6], {
          depth: 0.007,
          range: 0.16,
          spacing: 0.06,
        }),
      ],
      { depth: 0.0035, scale: 12 },
    ),
  };
}
