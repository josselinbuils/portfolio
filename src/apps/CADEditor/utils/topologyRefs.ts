import { type EdgeRef, type FaceRef, type Point3 } from '../types/Feature';
import {
  type Body,
  type BodyMesh,
  type MeshEdge,
  type MeshFace,
} from '../types/Model';
import { type BodySelection, type Selection } from '../types/Selection';
import { dot } from './plane';

const TOLERANCE = 1e-3;

/** A face stands for all the edges around it. */
export function createEdgeRefs(
  selection: BodySelection[],
  bodies: Body[],
): EdgeRef[] {
  return [...Map.groupBy(selection, ({ bodyId }) => bodyId)].flatMap(
    ([bodyId, items]) => {
      const { edges = [], faces = [] } =
        bodies.find(({ id }) => id === bodyId) ?? {};
      const indices = new Set(
        items.flatMap((item) => {
          if (item.kind === 'body') {
            return [];
          }
          return item.kind === 'edge' ? item.index : faces[item.index].edges;
        }),
      );
      return [...indices].map((index) => ({
        bodyId,
        center: edges[index].center,
        count: edges.length,
        index,
      }));
    },
  );
}

/** Returns undefined when the item is not a planar face. */
export function createFaceRef(
  item: Selection,
  bodies: Body[],
): FaceRef | undefined {
  if (item.kind !== 'face') {
    return;
  }
  const { bodyId, index } = item;
  const faces = bodies.find(({ id }) => id === bodyId)?.faces;

  if (faces) {
    const { center, normal } = faces[index];

    return normal && { bodyId, center, count: faces.length, index, normal };
  }
}

/** Finds an edge on a rebuilt body, if it still exists. */
export function resolveEdge(
  ref: EdgeRef,
  { edges }: BodyMesh,
): MeshEdge | undefined {
  return resolve(ref, edges, ({ center }) => isClose(center, ref.center));
}

/** Finds a planar face on a rebuilt body, if it still exists. */
export function resolveFace(
  ref: FaceRef,
  { faces }: BodyMesh,
): MeshFace | undefined {
  return resolve(
    ref,
    faces,
    ({ center, normal }) =>
      normal !== undefined &&
      isClose(normal, ref.normal) &&
      Math.abs(dot(center, normal) - dot(ref.center, normal)) < TOLERANCE,
  );
}

function isClose(a: Point3, b: Point3): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < TOLERANCE;
}

/**
 * The kernel lists edges and faces in a stable order, so the index holds as
 * long as only dimensions change. Otherwise only an item that has not moved can
 * be recognised.
 */
function resolve<Item>(
  { count, index }: EdgeRef,
  items: Item[],
  isMatching: (item: Item) => boolean,
): Item | undefined {
  return items.length === count ? items[index] : items.find(isMatching);
}
