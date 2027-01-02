import { type BufferGeometry } from 'three';

import { type Point } from '../../rider/fields';
import { createSurface } from '../shapes';

/** The side of a knob, with teeth, and the edge of its face. */
export function createKnurl(
  radius: number,
  height: number,
  teeth: number,
): BufferGeometry {
  return createSurface(
    Array.from({ length: 2 * teeth }, (_, index) => {
      const angle = (index / teeth) * Math.PI;
      const low = index % 2 ? 0.55 : 0;
      const profile: [number, number][] = [
        [radius - low, 0],
        [radius - 0.6 - low, height - 2.4],
        [radius - 1.3, height - 0.8],
        [radius - 2.3, height],
        [radius - 3.3, height - 0.2],
      ];
      return profile.map(([distance, out]): Point => [
        distance * Math.cos(angle),
        distance * Math.sin(angle),
        out,
      ]);
    }),
    { isRound: true },
  );
}
