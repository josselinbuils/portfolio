import { Vector3 } from 'three';

import { type Lamp } from './studios';

/** Unit vectors along the sides of a lamp, and to it. */
export function getLampAxes({
  direction,
}: Lamp): Record<'normal' | 'x' | 'y', Vector3> {
  const normal = new Vector3(...direction).normalize();
  const x = new Vector3(0, 1, 0).cross(normal).normalize();

  return { normal, x, y: normal.clone().cross(x) };
}
