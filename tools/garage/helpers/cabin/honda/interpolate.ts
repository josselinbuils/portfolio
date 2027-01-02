import { MathUtils } from 'three';

import { type Spot } from '../shapes';

/** Between points in any order of their first axis. */
export function interpolate(points: Spot[], at: number): number {
  const after = Math.max(
    points.findIndex(
      ([place], index) =>
        index > 0 && (place - at) * (points[index - 1][0] - at) <= 0,
    ),
    1,
  );
  const [[fromPlace, from], [toPlace, to]] = points.slice(after - 1);

  return MathUtils.lerp(from, to, (at - fromPlace) / (toPlace - fromPlace));
}
