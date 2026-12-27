import { type Shape3D } from 'replicad';

import { getExactEdge } from '@/apps/CADEditor/kernel/helpers/getExactEdge';
import { meshShape } from '@/apps/CADEditor/kernel/helpers/meshShape';
import { type Point2, type SketchShape } from '@/apps/CADEditor/types/Feature';
import { type Plane } from '@/apps/CADEditor/types/Model';
import { projectEdge, projectPoints } from '@/apps/CADEditor/utils/projectEdge';
import { getDistance } from '@/apps/CADEditor/utils/sketchEntities';

import { type FusionSketchCurve } from '../types/FusionTimeline';
import { findFace, getEdges } from './bodyParts';
import { type Conversion } from './Conversion';

type Projection = { index: number; shape: SketchShape };

/** The one of the kernel when it follows an edge. */
const PRECISION = 1e9;
const TOLERANCE = 5e-3;

/** Finds the edge of a body that a curve was projected from: the shape then follows it. */
export function createEdgeFollower(
  conversion: Conversion,
  support: Plane,
): (curve: FusionSketchCurve, shape: SketchShape) => SketchShape | undefined {
  const projections = new Map<string, Projection[]>();

  function getProjections(bodyId: string, body: Shape3D): Projection[] {
    const known = projections.get(bodyId);

    if (known) {
      return known;
    }
    const mesh = meshShape(body);
    const found = mesh.edges.flatMap((edge, index) => {
      const shape = projectEdge(mesh, edge, support);
      return shape ? [{ index, shape }] : [];
    });
    projections.set(bodyId, found);

    return found;
  }

  return ({ isConstruction, isReference, referencedEntity }, shape) => {
    if (!isReference || !referencedEntity || !('body' in referencedEntity)) {
      return;
    }
    const bodyId = conversion.bodyIds.get(referencedEntity.body.name) ?? '';
    const body = conversion.state.bodies.get(bodyId);

    if (!body) {
      return;
    }
    const { edges, faces } = meshShape(body);
    const face =
      referencedEntity.type === 'BRepFace'
        ? findFace(conversion, referencedEntity)
        : undefined;
    const ownEdges = face ? faces[face.index].edges : [];
    const found = getProjections(bodyId, body)
      .filter((projection) => isSameShape(projection.shape, shape))
      // Several edges may be on top of each other
      .sort(
        (a, b) =>
          Number(ownEdges.includes(b.index)) -
          Number(ownEdges.includes(a.index)),
      )
      .at(0);

    if (!found) {
      return;
    }
    const { center, count, hashCode } = edges[found.index];
    const projection = projectPoints(
      getExactEdge(getEdges(body).get(hashCode)!.wrapped, count / 2),
      support,
      PRECISION,
    );

    return (
      projection && {
        ...projection,
        ...(isConstruction ? { construction: true } : { isDrawn: true }),
        source: { bodyId, center, count: edges.length, index: found.index },
      }
    );
  };
}

function getHeight(shape: SketchShape): number {
  return shape.type === 'arc' ? shape.height : 0;
}

/** Whether they are at the same place, one of them being reversed or not. */
function isSameShape(a: SketchShape, b: SketchShape): boolean {
  if (a.type === 'circle' && b.type === 'circle') {
    return (
      getDistance([a.x, a.y], [b.x, b.y]) < TOLERANCE &&
      Math.abs(a.diameter - b.diameter) < TOLERANCE
    );
  }
  if (a.type !== b.type || !('points' in a) || !('points' in b)) {
    return false;
  }
  const [start, end] = [a.points[0], a.points.at(-1)!];
  const areEnds = (first: Point2, last: Point2, height: number) =>
    getDistance(start, first) < TOLERANCE &&
    getDistance(end, last) < TOLERANCE &&
    Math.abs(getHeight(a) - height) < TOLERANCE;
  const [otherStart, otherEnd] = [b.points[0], b.points.at(-1)!];

  return (
    areEnds(otherStart, otherEnd, getHeight(b)) ||
    areEnds(otherEnd, otherStart, -getHeight(b))
  );
}
