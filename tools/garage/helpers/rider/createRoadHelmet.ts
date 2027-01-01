import { Box3, Vector3 } from 'three';

import { type Cloth } from './Cloth';
import {
  createBox,
  createEllipsoid,
  createLoft,
  type Field,
  intersect,
  mirror,
  place,
  unite,
} from './fields';

export type HelmetColors = { shell: string; stripe: string; trim: string };

/** Around the middle of the head. */
export const HELMET_BOX = new Box3(
  new Vector3(-0.17, -0.2, -0.22),
  new Vector3(0.17, 0.2, 0.3),
);

/** A full face one of today. */
export function createRoadHelmet({
  shell,
  stripe,
  trim,
}: HelmetColors): Cloth[] {
  const skull = createEllipsoid([0, 0.018, -0.012], [0.124, 0.13, 0.15]);
  const jaw = createLoft([
    { at: [0, -0.095, 0.03], back: 0.115, front: 0.108, side: 0.099 },
    { at: [0, -0.05, 0.022], back: 0.125, front: 0.128, side: 0.113 },
    { at: [0, 0, 0.005], back: 0.13, front: 0.138, side: 0.119 },
  ]);
  const spoiler = place(
    createEllipsoid([0, 0, 0], [0.066, 0.014, 0.04]),
    [0, 0.082, -0.132],
    [-0.5, 0, 0],
  );
  const neckHole = createEllipsoid([0, -0.15, -0.005], [0.092, 0.07, 0.105]);
  const surface: Field = (x, y, z) => {
    const outside = unite(
      unite(skull(x, y, z), jaw(x, y, z), 0.05),
      spoiler(x, y, z),
      0.035,
    );
    return intersect(
      intersect(outside, -0.118 - y, 0.016),
      -neckHole(x, y, z),
      0.008,
    );
  };
  /** The hole for the eyes, lower on the sides. */
  const createPort =
    (margin: number): Field =>
    (_, y, z) => {
      const turn = Math.min(Math.max(1 - 10 * z, 0), 1);

      return intersect(
        Math.abs(y - 0.012 + 0.004 * turn) - 0.05 + 0.014 * turn - margin,
        0.028 - z - margin,
        0.05,
      );
    };
  const port = createPort(0);
  const stripes = (middle: number, halfWidth: number): Field => {
    return (x, y) =>
      Math.max(Math.abs(Math.abs(x) - middle) - halfWidth, -y - 0.02);
  };

  return [
    {
      box: HELMET_BOX,
      color: shell,
      field: (x, y, z) =>
        intersect(
          surface(x, y, z),
          0.001 - Math.max(port(x, y, z), -0.013 - surface(x, y, z)),
          0.003,
        ),
      material: 'paint',
      patches: [
        { color: stripe, field: stripes(0, 0.028) },
        { color: trim, field: stripes(0.036, 0.0035) },
        { color: trim, field: createPort(0.007), height: 0.0015 },
        { color: trim, field: (_, y) => y + 0.106 },
        // The vents
        {
          color: trim,
          field: createBox([0, -0.072, 0.15], [0.03, 0.008, 0.03], 0.007),
          height: -0.005,
        },
        {
          color: trim,
          field: mirror(
            createBox([0.058, 0.12, 0.05], [0.009, 0.05, 0.016], 0.006),
          ),
          height: -0.004,
        },
        {
          color: trim,
          field: mirror(
            createBox([0.05, 0.05, -0.15], [0.016, 0.005, 0.05], 0.004),
          ),
          height: -0.004,
        },
      ],
    },
    {
      box: HELMET_BOX,
      color: '#ffffff',
      field: (x, y, z) => {
        const distance = surface(x, y, z);

        return intersect(
          Math.max(distance - 0.0025, -0.012 - distance),
          port(x, y, z),
          0.004,
        );
      },
      material: 'darkGlass',
    },
    {
      // What the visor turns around
      box: HELMET_BOX,
      color: trim,
      field: mirror(
        createEllipsoid([0.121, 0.012, 0.022], [0.011, 0.026, 0.026]),
      ),
      material: 'body',
    },
  ];
}
