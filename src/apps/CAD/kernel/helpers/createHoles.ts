import {
  basicFaceExtrusion,
  cast,
  makePolygon,
  makeVertex,
  measureDistanceBetween,
  revolution,
  type Shape3D,
  Vector,
} from 'replicad';

import { type FeatureOf, type Point2, type Point3 } from '../../types/Feature';
import {
  getFacePlane,
  getHolePosition,
  type HoleContext,
} from '../../utils/holes';
import {
  add,
  dot,
  getPlaneAxes,
  planeToWorld,
  subtract,
} from '../../utils/plane';
import { getHoleRadius, getHoleSizes } from '../../utils/screws';
import { resolveFace } from '../../utils/topologyRefs';
import { type KernelState } from './applyFeature';
import { FeatureError } from './FeatureError';
import { findShape } from './findShape';
import { getBoxCorners } from './getBoxCorners';
import { meshShape } from './meshShape';
import { projectExactEdge } from './projectExactEdge';
import { runBoolean } from './runBoolean';

/** How far a hole goes beyond the body it goes through. */
const MARGIN = 1;

/** What the holes remove from each body, by body id. */
export function createHoles(
  { bodies, sketches }: KernelState,
  feature: FeatureOf<'hole'>,
): Map<string, Shape3D[]> {
  const { head } = getHoleSizes(feature);
  const solids = new Map<string, Shape3D[]>();
  const context: HoleContext = {
    getEdge: (ref, plane) => {
      const body = bodies.get(ref.bodyId);
      return body && projectExactEdge(body, ref, plane);
    },
    getSketch: (id) => sketches.get(id),
  };

  for (const hole of feature.holes) {
    const { bodyId } = hole.face;
    const body = bodies.get(bodyId);
    const mesh = body && meshShape(body);
    const plane = mesh && getFacePlane(hole.face, mesh);

    if (!plane) {
      throw new FeatureError(
        'The face of a hole no longer exists. Edit it to place the hole again.',
      );
    }
    const center = planeToWorld(plane, getHolePosition(hole, plane, context));
    const inside = add([0, 0, 0], plane.normal, -1);
    const depth = feature.throughAll
      ? getThickness(body, center, inside) + MARGIN
      : feature.depth;

    if (getDistanceToFace(center, body, hole) > getHoleRadius(feature)) {
      throw new FeatureError(
        'A hole is no longer on its face. Edit it to move the hole.',
      );
    }
    if (head && depth <= head.depth) {
      throw new FeatureError(
        `The hole must be deeper than its head, which takes ${head.depth.toFixed(1)} mm.`,
      );
    }
    solids.set(bodyId, [
      ...(solids.get(bodyId) ?? []),
      createSolid(feature, center, inside, depth),
    ]);
  }
  return solids;
}

function createSolid(
  feature: FeatureOf<'hole'>,
  center: Point3,
  inside: Point3,
  depth: number,
): Shape3D {
  const { diameter, head } = getHoleSizes(feature);
  const { x, y } = getPlaneAxes({ normal: inside });
  const radius = diameter / 2;
  const isNut = feature.kind === 'nut';
  /** Distance from the axis and depth of each corner of what is turned around it. */
  const profile: Point2[] = [[0, 0]];

  if (head && !isNut) {
    profile.push([head.width / 2, 0]);
  }
  if (feature.kind === 'counterbore') {
    profile.push([head!.width / 2, head!.depth]);
  }
  profile.push([radius, isNut || !head ? 0 : head.depth]);
  profile.push([radius, depth], [0, depth]);

  const hole = revolution(
    makePolygon(
      profile.map(([distance, height]) =>
        add(add(center, x, distance), inside, height),
      ),
    ),
    center,
    inside,
  );

  if (!isNut) {
    return hole;
  }
  // A corner at the top lets it be printed on a vertical side
  const corners = Array.from({ length: 6 }, (_, index) => {
    const angle = (index * Math.PI) / 3;
    const reach = head!.width / Math.sqrt(3);

    return add(
      add(center, y, reach * Math.cos(angle)),
      x,
      reach * Math.sin(angle),
    );
  });

  return runBoolean(
    hole,
    basicFaceExtrusion(
      makePolygon(corners),
      new Vector(add([0, 0, 0], inside, head!.depth)),
    ),
    'join',
  );
}

function getDistanceToFace(
  point: Point3,
  body: Shape3D,
  { face }: FeatureOf<'hole'>['holes'][number],
): number {
  const hashCode = resolveFace(face, meshShape(body))!.hashCode;
  const vertex = makeVertex(point);
  const distance = measureDistanceBetween(
    vertex,
    cast(findShape(body, 'TopAbs_FACE', hashCode)!),
  );
  vertex.delete();

  return distance;
}

/** Of the box around a body, from a point of its surface. */
function getThickness(body: Shape3D, point: Point3, direction: Point3): number {
  return Math.max(
    ...getBoxCorners(body).map((corner) =>
      dot(subtract(corner, point), direction),
    ),
  );
}
