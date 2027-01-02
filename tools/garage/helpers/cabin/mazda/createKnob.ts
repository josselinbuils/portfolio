import { type BufferGeometry, MathUtils } from 'three';

import { type Point } from '../../rider/fields';
import { createRing, createSurface } from '../shapes';

const PADS = 10;
const RIDGES = 5;

/** A knob that faces the driver, from 0 to its height, with pads to hold it. */
export function createKnob(
  radius: number,
  height: number,
): { bright: BufferGeometry[]; face: BufferGeometry } {
  const ring = createRing(
    [
      [radius - 1, 0],
      [radius, 0.8],
      [radius, height - 2],
      [radius - 1, height - 0.4],
      [radius - 2.2, height],
      [0.87 * radius, height - 0.2],
      [0.84 * radius, height - 1.6],
    ],
    72,
  );
  const face = createRing(
    [
      [0.85 * radius, height - 3],
      [0.85 * radius, height - 1.8],
      [0.82 * radius, height - 1.4],
      [0, height - 1.4],
    ],
    48,
  );
  const pads = Array.from({ length: PADS }, (_, pad) =>
    createSurface(
      Array.from({ length: 2 * RIDGES + 1 }, (_row, row) => {
        const angle = MathUtils.degToRad(
          (360 * (pad + 0.5)) / PADS + (22 * (row / RIDGES - 1)) / 2,
        );
        const out = radius + (row % 2 ? 0.9 : 0.1);

        return [0.14 * height, 0.2 * height, 0.8 * height, 0.86 * height].map(
          (place, column): Point => {
            const distance = column % 3 ? out : radius - 0.2;
            return [
              distance * Math.sin(angle),
              distance * Math.cos(angle),
              place,
            ];
          },
        );
      }),
    ),
  );
  return { bright: [ring, ...pads], face };
}
