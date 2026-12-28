import {
  type CornerRef,
  type EdgeRef,
  type ExtrusionEnd,
  type FaceRef,
  type Point3,
  type SeatRef,
} from '../types/Feature';
import { type MeasuredItem } from '../types/Measure';
import {
  type Body,
  type BodyMesh,
  type MeshEdge,
  type MeshFace,
} from '../types/Model';
import { type BodySelection, type Selection } from '../types/Selection';
import { dot } from './plane';

const TOLERANCE = 1e-3;

/** Any edge, as the straight ones and the circles both have an axis, or a round face. */
export function createAxisRef(
  item: Selection,
  bodies: Body[],
): SeatRef | undefined {
  if (item.kind !== 'edge' && item.kind !== 'face') {
    return;
  }
  const { bodyId, index, kind } = item;
  const { edges = [], faces = [] } =
    bodies.find(({ id }) => id === bodyId) ?? {};
  const items = kind === 'edge' ? edges : faces;

  return items.length > index && (kind === 'edge' || !faces[index].normal)
    ? { bodyId, center: items[index].center, count: items.length, index, kind }
    : undefined;
}

/** Finds the end of an edge that is at a point. */
export function createCornerRef(
  point: Point3,
  bodies: Body[],
): CornerRef | undefined {
  for (const { id: bodyId, ...mesh } of bodies) {
    const { edges } = mesh;

    for (const [index, edge] of edges.entries()) {
      const end = (['first', 'last'] as const).find((name) =>
        isClose(getEdgeEnd(mesh, edge, name), point),
      );
      if (end) {
        const { center } = edge;
        const count = edges.length;

        return { bodyId, center, count, end, index, kind: 'corner', point };
      }
    }
  }
}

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

/** Where an extrusion can stop: any face, or the end of an edge. */
export function createEndRef(
  item: MeasuredItem,
  bodies: Body[],
): ExtrusionEnd['ref'] {
  if (item.kind === 'point') {
    return createCornerRef(item.point, bodies);
  }
  const ref = item.kind === 'face' ? createSeatRef(item, bodies) : undefined;

  return ref && { ...ref, kind: 'face' };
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

/** Finds the end of an edge on a rebuilt body, if it still exists. */
export function resolveCorner(
  ref: CornerRef,
  mesh: BodyMesh,
): Point3 | undefined {
  const edge = resolveEdge(ref, mesh);

  if (!edge) {
    return;
  }
  const point = getEdgeEnd(mesh, edge, ref.end);

  // An edge that is recognised by its place may have been turned over
  return mesh.edges.length === ref.count || isClose(point, ref.point)
    ? point
    : getEdgeEnd(mesh, edge, ref.end === 'first' ? 'last' : 'first');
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
  const isParallel = ({ normal }: MeshFace) =>
    normal !== undefined && isClose(normal, ref.normal);
  const getHeight = ({ center }: Pick<MeshFace, 'center'>) =>
    dot(center, ref.normal);
  const isMatching = (face: MeshFace) =>
    isParallel(face) && Math.abs(getHeight(face) - getHeight(ref)) < TOLERANCE;
  const face = resolve(ref, faces, isMatching);

  // The faces may be in another order, even when there are as many of them
  return face && !isParallel(face) ? (faces.find(isMatching) ?? face) : face;
}

/** Finds a face, flat or not, or what is on the same plane once its outline has changed. */
export function resolveOpenFace(
  ref: SeatRef,
  mesh: BodyMesh,
): MeshFace | undefined {
  const { faces } = mesh;
  const sameFace =
    faces.length === ref.count ? undefined : resolveSameFace(ref, mesh);

  return sameFace ?? faces.at(resolveSeat(ref, mesh));
}

/** Finds a face, flat or not. Another one on the same plane is not enough. */
export function resolveSameFace(
  ref: SeatRef,
  { faces }: BodyMesh,
): MeshFace | undefined {
  return resolve(
    ref,
    faces,
    ({ center, normal }) =>
      isClose(center, ref.center) && Boolean(normal) === Boolean(ref.normal),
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

function getEdgeEnd(
  { lines }: BodyMesh,
  { count, start }: MeshEdge,
  end: CornerRef['end'],
): Point3 {
  const position = 3 * (end === 'first' ? start : start + count - 1);

  return [...lines.subarray(position, position + 3)] as Point3;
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
