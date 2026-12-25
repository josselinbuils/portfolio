import { type Feature, type FeatureOf } from '../../../types/Feature';
import { type Model, type Plane } from '../../../types/Model';
import { planeToWorld } from '../../../utils/plane';
import { getOutline } from '../../../utils/sketchEntities';
import { getClosedShapes } from '../../../utils/sketchProfile';

/** Center and direction of what is extruded. */
export function getExtrusionAxis(
  { face, profiles, sketchId }: FeatureOf<'extrude'>,
  features: Feature[],
  sketchPlanes: Model['sketchPlanes'],
): Plane | undefined {
  if (sketchId === '') {
    return face && { normal: face.normal, origin: face.center };
  }
  const sketch = features.find(({ id }) => id === sketchId);
  const plane = sketchPlanes[sketchId] as Plane | undefined;
  const points =
    sketch?.type === 'sketch'
      ? getClosedShapes(sketch)
          .filter((_, index) => profiles?.includes(index) ?? true)
          .flatMap(getOutline)
      : [];

  if (!plane || points.length === 0) {
    return undefined;
  }
  const getMiddle = (values: number[]) =>
    (Math.min(...values) + Math.max(...values)) / 2;

  return {
    normal: plane.normal,
    origin: planeToWorld(plane, [
      getMiddle(points.map(([x]) => x)),
      getMiddle(points.map(([, y]) => y)),
    ]),
  };
}
