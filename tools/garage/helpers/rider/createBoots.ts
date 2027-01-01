import { Box3, Vector3 } from 'three';

import { type Shape } from './Cloth';
import { type Skeleton } from './createSkeleton';
import {
  createBand,
  createBox,
  createCreases,
  createLoft,
  type Field,
  intersect,
  mirror,
  place,
  unite,
} from './fields';

/** With the feet on the pegs. The shaft goes around the leg, up to a height from the ankle. */
export function createBoots(
  { ankle, foot, footPitch, knee }: Skeleton,
  shaft: number,
): Shape & { sole: Field } {
  const inBoot = (field: Field) =>
    mirror(place(field, foot.toArray(), [footPitch, 0.1, 0]));
  const upper = createLoft([
    { at: [0.004, 0.047, 0.128], front: 0.02, side: 0.03 },
    { at: [0.006, 0.052, 0.1], back: 0.03, front: 0.028, side: 0.044 },
    { at: [0.003, 0.056, 0.05], back: 0.034, front: 0.036, side: 0.049 },
    { at: [0, 0.064, 0], back: 0.04, front: 0.047, side: 0.043 },
    { at: [0, 0.074, -0.05], back: 0.05, front: 0.06, side: 0.038 },
    { at: [0, 0.075, -0.1], back: 0.05, front: 0.06, side: 0.038 },
    { at: [0, 0.066, -0.132], back: 0.045, front: 0.045, side: 0.034 },
  ]);
  const sole = createLoft([
    { at: [0.004, 0.02, 0.124], front: 0.016, side: 0.034 },
    { at: [0.006, 0.014, 0.09], front: 0.016, side: 0.049 },
    { at: [0.003, 0.014, 0.04], front: 0.016, side: 0.05 },
    { at: [0, 0.016, -0.03], front: 0.014, side: 0.038 },
    { at: [0, 0.014, -0.1], front: 0.016, side: 0.041 },
    { at: [0, 0.014, -0.145], front: 0.016, side: 0.037 },
  ]);
  const heel = createBox([0, 0.002, -0.112], [0.037, 0.022, 0.042], 0.008);
  const shoe = inBoot((x, y, z) =>
    unite(
      unite(upper(x, y, z), Math.max(sole(x, y, z), 0.001 - y), 0.006),
      heel(x, y, z),
      0.006,
    ),
  );
  const shank = knee.clone().sub(ankle).normalize();
  const at = (height: number) =>
    ankle.clone().addScaledVector(shank, height).toArray();
  const leg = createLoft([
    { at: at(-0.035), front: 0.046, side: 0.04 },
    { at: at(0.03), front: 0.048, side: 0.044 },
    { at: at(0.12), back: 0.06, front: 0.05, side: 0.052 },
    { at: at(0.25), back: 0.07, front: 0.056, side: 0.062 },
    { at: at(0.3), back: 0.072, front: 0.058, side: 0.064 },
  ]);
  const top = createBand(ankle, shank, -1, shaft);
  const creases = createCreases(at(0.03), shank.toArray(), {
    depth: 0.006,
    range: 0.1,
    spacing: 0.028,
  });

  return {
    box: new Box3(
      new Vector3(-0.34, foot.y - 0.08, foot.z - 0.34),
      new Vector3(0.34, foot.y + 0.5, foot.z + 0.3),
    ),
    field: (x, y, z) => {
      const side = Math.abs(x);
      const shin = intersect(leg(side, y, z), top(side, y, z), 0.008);

      return unite(shoe(x, y, z), shin, 0.03) + creases(x, y, z);
    },
    sole: inBoot((_, y, z) => y - 0.026 - 0.05 * Math.max(z - 0.06, 0)),
  };
}
