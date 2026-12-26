import {
  type EdgeRef,
  type FaceRef,
  type Point3,
  type SeatRef,
} from '../types/Feature';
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

/** Returns undefined for what a body cannot be assembled with. */
export function createSeatRef(
  item: Selection,
  bodies: Body[],
): SeatRef | undefined {
  if (item.kind !== 'edge' && item.kind !== 'face') {
    return;
  }
  const { bodyId, index, kind } = item;
  const body = bodies.find(({ id }) => id === bodyId);

  if (!body || (kind === 'edge' && !isClosedEdge(body, body.edges[index]))) {
    return;
  }
  const items = kind === 'edge' ? body.edges : body.faces;

  return {
    bodyId,
    center: items[index].center,
    count: items.length,
    index,
    kind,
    normal: kind === 'face' ? body.faces[index].normal : undefined,
  };
}

/** Its two ends are the same point. */
export function isClosedEdge(
  { lines }: BodyMesh,
  { count, start }: MeshEdge,
): boolean {
  return [0, 1, 2].every(
    (axis) => lines[3 * start + axis] === lines[3 * (start + count - 1) + axis],
  );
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

/** Index of the face or of the edge on a rebuilt body, or -1. */
export function resolveSeat(ref: SeatRef, mesh: BodyMesh): number {
  if (ref.kind === 'edge') {
    return mesh.edges.indexOf(resolveEdge(ref, mesh)!);
  }
  const { normal } = ref;
  const face = normal
    ? resolveFace({ ...ref, normal }, mesh)
    : resolve(ref, mesh.faces, ({ center }) => isClose(center, ref.center));

  return mesh.faces.indexOf(face!);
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
