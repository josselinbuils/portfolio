import { Box3, Vector3 } from 'three';

import { type Shape } from './Cloth';
import { type Skeleton } from './createSkeleton';
import { createHips } from './createTrousers';
import {
  crease,
  createBand,
  createCreases,
  createLoft,
  intersect,
  type Point,
  unite,
} from './fields';

type Cut = {
  /** Of the collar, from the neck. */
  collar: number;
  /** How far below the hips it goes. */
  hem: number;
  /** From the skin. */
  loose: number;
  /** Where the sleeves end, from the wrist. */
  sleeve: number;
  /** How much a belt makes it thinner. */
  waist: number;
};

export function createJacket(
  skeleton: Skeleton,
  { collar, hem, loose, sleeve, waist }: Cut,
): Shape {
  const { elbow, neck, pelvis, shoulder, spine, wrist } = skeleton;
  const back = new Vector3(0, spine.z, -spine.y);
  const onBack = (height: number, bulge: number, side = 0): Point =>
    pelvis
      .clone()
      .addScaledVector(spine, height)
      .addScaledVector(back, bulge)
      .setX(side)
      .toArray();
  const between = (from: Vector3, to: Vector3, ratio: number): Point =>
    from.clone().lerp(to, ratio).toArray();
  const torso = createLoft([
    {
      at: onBack(-0.1, 0.005),
      back: 0.135,
      front: 0.11,
      side: 0.17 + loose,
    },
    { at: onBack(0, 0.008), back: 0.13, front: 0.11, side: 0.17 + loose },
    {
      at: onBack(0.088, 0.018),
      back: 0.108 - waist,
      front: 0.105 - waist,
      side: 0.158 + loose - waist,
    },
    {
      at: onBack(0.17, 0.03),
      back: 0.102 + loose,
      front: 0.11,
      side: 0.157 + loose,
    },
    {
      at: onBack(0.32, 0.036),
      back: 0.108 + loose,
      front: 0.125,
      side: 0.17 + loose,
    },
    { at: onBack(0.43, 0.022), back: 0.115, front: 0.115, side: 0.172 },
    { at: onBack(0.51, 0.004), back: 0.1, front: 0.085, side: 0.13 },
    { at: onBack(0.57, -0.012), back: 0.07, front: 0.065, side: 0.075 },
  ]);
  const hips = createHips(skeleton);
  const trapezius = createLoft([
    {
      at: [shoulder.x + 0.005, shoulder.y + 0.01, shoulder.z],
      front: 0.055,
      side: 0.055,
    },
    { at: between(shoulder, neck, 0.5), front: 0.06, side: 0.06 },
    { at: between(shoulder, neck, 0.95), front: 0.055, side: 0.055 },
  ]);
  const upperArm = createLoft([
    { at: elbow.toArray(), front: 0.05 + loose, side: 0.05 + loose },
    {
      at: between(elbow, shoulder, 0.3),
      front: 0.053 + loose,
      side: 0.051 + loose,
    },
    {
      at: between(elbow, shoulder, 0.65),
      front: 0.061 + loose,
      side: 0.055 + loose,
    },
    {
      at: between(elbow, shoulder, 0.95),
      front: 0.066 + loose,
      side: 0.06 + loose,
    },
  ]);
  const forearm = createLoft([
    { at: wrist.toArray(), front: 0.034 + loose / 2, side: 0.036 + loose / 2 },
    {
      at: between(wrist, elbow, 0.25),
      front: 0.037 + loose,
      side: 0.039 + loose,
    },
    {
      at: between(wrist, elbow, 0.7),
      front: 0.049 + loose,
      side: 0.049 + loose,
    },
    { at: elbow.toArray(), front: 0.05 + loose, side: 0.05 + loose },
  ]);
  const collarRing = createLoft([
    {
      at: [0, neck.y - 0.06, neck.z - 0.008],
      back: 0.08,
      front: 0.075,
      side: 0.084,
    },
    { at: neck.toArray(), back: 0.071, front: 0.07, side: 0.07 },
    { at: [0, neck.y + 0.06, neck.z + 0.012], front: 0.072, side: 0.071 },
  ]);
  const armAxis = elbow.clone().sub(shoulder).normalize();
  const forearmAxis = wrist.clone().sub(elbow).normalize();
  const elbowFront = elbow
    .clone()
    .addScaledVector(armAxis, -0.045)
    .addScaledVector(forearmAxis, 0.045);
  const bottom = createBand(pelvis, spine, -hem, 1);
  const collarTop = createBand(neck, new Vector3(0, 1, 0.1), -0.12, collar);
  const cuffs = createBand(wrist, forearmAxis, -1, -sleeve);

  const jacket = crease(
    (x, y, z) => {
      const side = Math.abs(x);
      const body = unite(
        Math.min(torso(x, y, z), hips(x, y, z) - 0.007),
        trapezius(side, y, z),
        0.06,
      );
      const arm = intersect(
        unite(upperArm(side, y, z), forearm(side, y, z), 0.03),
        cuffs(side, y, z),
        0.006,
      );
      const ring = intersect(collarRing(x, y, z), collarTop(x, y, z), 0.008);

      return intersect(
        unite(unite(body, arm, 0.045), ring, 0.012),
        bottom(x, y, z),
        0.01,
      );
    },
    [
      createCreases(
        elbowFront.toArray(),
        armAxis.clone().sub(forearmAxis).toArray(),
        { depth: 0.013 + loose / 2, range: 0.12, spacing: 0.036 },
      ),
      createCreases(
        between(elbow, wrist, 0.75),
        forearmAxis
          .clone()
          .add(new Vector3(0.35, 0, -0.2))
          .toArray(),
        {
          depth: 0.005 + loose / 3,
          range: 0.12,
          spacing: 0.037,
        },
      ),
      // Above the belt
      createCreases(onBack(0.14, 0.09), [0.25, spine.y, spine.z], {
        depth: 0.004 + loose,
        range: 0.2,
        spacing: 0.07,
      }),
      // Gathered by the belt
      createCreases(onBack(0.11, 0.11), [1, 0.1, 0], {
        depth: waist,
        range: 0.15,
        spacing: 0.05,
      }),
      createCreases(onBack(0.14, -0.1), [0, spine.y, spine.z], {
        depth: 0.012,
        range: 0.18,
        spacing: 0.05,
      }),
      // From the armpits to the middle of the back
      createCreases(onBack(0.34, 0.08, 0.16), [0.8, 0.55, 0.2], {
        depth: 0.008,
        range: 0.17,
        spacing: 0.06,
      }),
    ],
    { depth: 0.0035, scale: 13 },
  );

  return {
    box: new Box3(
      new Vector3(-0.5, pelvis.y - 0.2, pelvis.z - 0.25),
      new Vector3(0.5, neck.y + 0.1, wrist.z + 0.1),
    ),
    // The folds never show the trousers
    field: (x, y, z) =>
      Math.min(
        jacket(x, y, z),
        Math.max(hips(x, y, z) - 0.0045, bottom(x, y, z)),
      ),
  };
}
