import { type FeatureOf, type Point3 } from '../../../types/Feature';
import { type Body, type MeshFace, type Plane } from '../../../types/Model';
import { add, cross, dot, normalise, subtract } from '../../../utils/plane';
import { resolveOpenFace } from '../../../utils/topologyRefs';

/** Along a side of a face, whose middle is left free to be clicked. */
const ARROW_POSITION = 0.2;

type Segment = [Point3, Point3];

/**
 * Where the thickness of the walls of a hollow body is seen: from a side of an
 * open face to its middle, or of the largest flat face when none is open.
 */
export function getWallAxis(
  { bodyId, faces }: Pick<FeatureOf<'hollow'>, 'bodyId' | 'faces'>,
  bodies: Body[],
): Plane | undefined {
  const body = bodies.find(({ id }) => id === bodyId);

  if (!body) {
    return;
  }
  const face =
    faces
      .map((ref) => resolveOpenFace(ref, body))
      .find((openFace) => openFace?.normal) ?? getLargestFace(body);

  if (!face?.normal) {
    return;
  }
  const [start, end] = getLongest(
    face.edges.flatMap((index) => getSegments(body, index)),
  );
  const origin = add(start, subtract(end, start), ARROW_POSITION);
  const inward = normalise(cross(face.normal, subtract(end, start)));
  const isTurned = dot(inward, subtract(face.center, origin)) < 0;

  return { normal: isTurned ? add([0, 0, 0], inward, -1) : inward, origin };
}

function getArea(
  { triangles, vertices }: Body,
  { count, start }: MeshFace,
): number {
  let area = 0;

  for (let index = start; index < start + count; index += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) =>
      getPoint(vertices, triangles[index + corner]),
    );
    area += Math.hypot(...cross(subtract(b, a), subtract(c, a)));
  }
  return area;
}

function getLargestFace(body: Body): MeshFace | undefined {
  return body.faces
    .filter(({ normal }) => normal)
    .reduce<MeshFace | undefined>(
      (largest, face) =>
        largest && getArea(body, largest) > getArea(body, face)
          ? largest
          : face,
      undefined,
    );
}

function getLongest(segments: Segment[]): Segment {
  const getLength = ([start, end]: Segment) =>
    Math.hypot(...subtract(end, start));

  return segments.reduce((longest, segment) =>
    getLength(segment) > getLength(longest) ? segment : longest,
  );
}

function getPoint(coordinates: Float32Array, index: number): Point3 {
  return [...coordinates.subarray(3 * index, 3 * index + 3)] as Point3;
}

function getSegments({ edges, lines }: Body, index: number): Segment[] {
  const { count, start } = edges[index];

  return Array.from({ length: count / 2 }, (_, position) => [
    getPoint(lines, start + 2 * position),
    getPoint(lines, start + 2 * position + 1),
  ]);
}
