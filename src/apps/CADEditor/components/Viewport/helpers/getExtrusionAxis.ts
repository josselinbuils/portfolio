import { type Feature, type FeatureOf } from '../../../types/Feature';
import { type Body, type Model, type Plane } from '../../../types/Model';
import { add, getDistanceAlong, planeToWorld } from '../../../utils/plane';
import { getOutline } from '../../../utils/sketchEntities';
import { getFilledOutlines } from '../../../utils/sketchProfile';
import { resolveFace } from '../../../utils/topologyRefs';

/** Where an extrusion starts, at the center of its profile, and its direction. */
export function getExtrusionAxis(
  extrusion: FeatureOf<'extrude'>,
  features: Feature[],
  sketchPlanes: Model['sketchPlanes'],
  bodies: Body[],
): Plane | undefined {
  const { start } = extrusion;
  const axis = getProfileAxis(extrusion, features, sketchPlanes);

  if (!axis || !start) {
    return axis;
  }
  const { normal, origin } = axis;
  const { face, from, offset } = start;
  const body = bodies.find(({ id }) => id === face?.bodyId);
  const support = body && from === 'face' && resolveFace(face!, body);
  const distance = support
    ? getDistanceAlong(normal, origin, { normal, origin: support.center })
    : 0;

  return { normal, origin: add(origin, normal, distance + offset) };
}

/** Center and direction of what is extruded. */
function getProfileAxis(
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
      ? getFilledOutlines(sketch, profiles).shapes.flatMap(getOutline)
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
