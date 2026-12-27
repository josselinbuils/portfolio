import {
  type AnyShape,
  type Edge,
  type Face,
  makeVertex,
  measureArea,
  measureDistanceBetween,
  type Shape3D,
} from 'replicad';

import { meshShape } from '@/apps/CADEditor/kernel/helpers/meshShape';
import {
  type CornerRef,
  type EdgeRef,
  type FaceRef,
  type Point3,
  type SeatRef,
} from '@/apps/CADEditor/types/Feature';
import { createCornerRef } from '@/apps/CADEditor/utils/topologyRefs';

import {
  type FusionEdge,
  type FusionFace,
  type FusionVertex,
} from '../types/FusionTimeline';
import { type Conversion } from './Conversion';
import { getDistance3D, getOffsetFrom, toArea, toPoint } from './geometry';

/** How far an edge or a face can be from the one of Fusion. */
const DISTANCE_MAX = 0.02;
const NORMAL_GAP_MAX = 1e-4;

export function findCorner(
  { bodyIds, state }: Conversion,
  { body, geometry }: FusionVertex,
): CornerRef | undefined {
  const id = bodyIds.get(body.name) ?? '';
  const shape = state.bodies.get(id);

  return (
    shape && createCornerRef(toPoint(geometry), [{ ...meshShape(shape), id }])
  );
}

export function findEdge(
  conversion: Conversion,
  { body, middle }: FusionEdge,
): EdgeRef {
  const { id, shape } = conversion.getBody(body.name);
  const { edges } = meshShape(shape);
  const shapes = getEdges(shape);
  const [closest] = edges
    .map(({ center, hashCode }, index) => ({
      center,
      distance: getDistanceTo(shapes.get(hashCode)!, toPoint(middle)),
      index,
    }))
    .sort((a, b) => a.distance - b.distance);

  if (closest.distance > DISTANCE_MAX) {
    throw new Error(
      `an edge was not found, the closest one is ${closest.distance.toFixed(3)} mm away`,
    );
  }
  const { center, index } = closest;

  return { bodyId: id, center, count: edges.length, index };
}

/** Any face, flat or not. Undefined when there is none at the same place. */
export function findFace(
  { bodyIds, state }: Conversion,
  face: FusionFace,
): SeatRef | undefined {
  const bodyId = bodyIds.get(face.body.name) ?? '';
  const shape = state.bodies.get(bodyId);

  if (!shape) {
    return;
  }
  const { faces } = meshShape(shape);
  const shapes = getFaces(shape);
  const [point, centroid] = [face.point, face.centroid].map(toPoint);
  const isFlat = face.geometry.type === 'Plane';
  const candidates = faces
    .flatMap(({ center, hashCode, normal }, index) => {
      const isSamePlane =
        normal &&
        face.normal &&
        getDistance3D(normal, face.normal) < NORMAL_GAP_MAX &&
        Math.abs(getOffsetFrom(centroid, center, normal)) < DISTANCE_MAX;

      return (isFlat ? isSamePlane : !normal)
        ? [
            {
              areaGap: Math.abs(
                measureArea(shapes.get(hashCode)!) - toArea(face.area),
              ),
              center,
              distance: getDistanceTo(shapes.get(hashCode)!, point),
              index,
              normal,
            },
          ]
        : [];
    })
    .sort((a, b) =>
      a.distance < DISTANCE_MAX && b.distance < DISTANCE_MAX
        ? a.areaGap - b.areaGap
        : a.distance - b.distance,
    );
  const found = candidates.at(0);

  return found && (isFlat || found.distance < DISTANCE_MAX)
    ? {
        bodyId,
        center: found.center,
        count: faces.length,
        index: found.index,
        kind: 'face',
        ...(found.normal && { normal: found.normal }),
      }
    : undefined;
}

export function findFlatFace(
  conversion: Conversion,
  face: FusionFace,
): FaceRef | undefined {
  const { kind, normal, ...ref } = findFace(conversion, face) ?? {};

  return normal && 'bodyId' in ref ? { ...ref, normal } : undefined;
}

export function getEdges({ edges }: Shape3D): Map<number, Edge> {
  return new Map(edges.map((edge) => [edge.hashCode, edge]));
}

function getDistanceTo(shape: AnyShape, point: Point3): number {
  const vertex = makeVertex(point);
  const distance = measureDistanceBetween(vertex, shape);
  vertex.delete();

  return distance;
}

function getFaces({ faces }: Shape3D): Map<number, Face> {
  return new Map(faces.map((face) => [face.hashCode, face]));
}
