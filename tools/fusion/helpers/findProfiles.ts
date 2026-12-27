import { type Point2 } from '@/apps/CADEditor/types/Feature';
import {
  getFilledOutlines,
  getSketchAreas,
  groupOutlines,
} from '@/apps/CADEditor/utils/sketchProfile';
import { getArea } from '@/apps/CADEditor/utils/sketchSides';

import { type FusionProfile } from '../types/FusionTimeline';
import { type Conversion } from './Conversion';
import { type ConvertedSketch } from './convertSketch';
import { sampleCurve, toArea } from './geometry';

/** Relative. */
const AREA_GAP_MAX = 1e-3;
const CURVE_SEGMENTS = 256;
const TURN = 0.3183;

/** Positions of the areas of a converted sketch that the profiles of Fusion cover. */
export function findProfiles(
  { state }: Conversion,
  { id, toPlane }: ConvertedSketch,
  profiles: FusionProfile[],
): number[] {
  const sketch = state.sketches.get(id)!;
  const isInside = profiles.map((profile) =>
    createInsideTest(profile, toPlane),
  );
  const indexes = getSketchAreas(sketch).areas.flatMap(
    ({ innerPoint }, index) =>
      isInside.some((test) => test(innerPoint)) ? [index] : [],
  );
  const area = groupOutlines(getFilledOutlines(sketch, indexes).shapes)
    .flatMap(({ holes, outline }) => [
      getArea(outline),
      ...holes.map((hole) => -getArea(hole)),
    ])
    .reduce((sum, value) => sum + value, 0);
  const expected = profiles.reduce(
    (sum, profile) => sum + toArea(profile.area),
    0,
  );

  if (Math.abs(area - expected) > AREA_GAP_MAX * expected) {
    throw new Error(
      `its profile covers ${expected.toFixed(3)} mm² in Fusion, but ${area.toFixed(3)} mm² in the sketch`,
    );
  }
  return indexes;
}

/** Even-odd rule, whatever the order of the curves. */
function createInsideTest(
  { loops }: FusionProfile,
  toPlane: ConvertedSketch['toPlane'],
): (point: Point2) => boolean {
  const segments = loops.flatMap(({ curves }) =>
    curves.flatMap(({ geometry }) => {
      const points = sampleCurve(
        geometry,
        geometry.type === 'Line3D' ? 1 : CURVE_SEGMENTS,
      ).map((point) => turn(toPlane(point)));

      return points.slice(1).map((end, index) => [points[index], end]);
    }),
  );

  return (point) => {
    const [x, y] = turn(point);

    return (
      segments.filter(
        ([[startX, startY], [endX, endY]]) =>
          startY > y !== endY > y &&
          x < ((endX - startX) * (y - startY)) / (endY - startY) + startX,
      ).length %
        2 ===
      1
    );
  };
}

/** Any angle that a sketch does not use: a point is then never level with the end of a curve. */
function turn([x, y]: Point2): Point2 {
  return [x - TURN * y, y + TURN * x];
}
