import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Ray,
  type Vector3,
} from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { type NamedBody } from '../createRaceNodes';
import { type Point } from '../rider/fields';

/** The first surface from a point towards a direction, and where it looks. */
export type Probe = (
  from: Point,
  direction: Point,
) => { normal: Vector3; point: Point } | undefined;

/** Finds the surfaces of bodies, in the axes of the shapes made by code. */
export function createProbe(bodies: NamedBody[], names: RegExp): Probe {
  const tree = new MeshBVH(
    mergeGeometries(
      bodies
        .filter(({ name }) => names.test(name))
        .map(({ body }) =>
          new BufferGeometry()
            .setAttribute('position', new BufferAttribute(body.vertices, 3))
            .setIndex(new BufferAttribute(body.triangles, 1)),
        ),
    ).rotateX(-Math.PI / 2),
  );
  const ray = new Ray();

  return (from, direction) => {
    ray.origin.set(...from);
    ray.direction.set(...direction).normalize();
    const hit = tree.raycastFirst(ray, DoubleSide);

    if (!hit) {
      return undefined;
    }
    const normal = hit.face!.normal.clone();

    return {
      normal: normal.dot(ray.direction) > 0 ? normal.negate() : normal,
      point: hit.point.toArray(),
    };
  };
}

/** The side of a plane where its distance is positive, in the axes of the shapes made by code. */
export function cutBody(
  shownBody: NamedBody,
  getDistance: (...point: Point) => number,
): NamedBody {
  const { body } = shownBody;
  const normals: number[] = [];
  const vertices: number[] = [];

  for (let index = 0; index < body.triangles.length; index += 3) {
    const corners = [0, 1, 2].map((corner) => {
      const start = 3 * body.triangles[index + corner];
      const [x, y, z] = body.vertices.subarray(start, start + 3);

      return {
        distance: getDistance(x, z, -y),
        values: [x, y, z, ...body.normals.subarray(start, start + 3)],
      };
    });
    const loop = corners.flatMap((corner, place) => {
      const next = corners[(place + 1) % 3];
      const isCut = corner.distance > 0 !== next.distance > 0;
      const ratio = corner.distance / (corner.distance - next.distance);
      const cut = corner.values.map(
        (value, axis) => value + (next.values[axis] - value) * ratio,
      );
      return [
        ...(corner.distance > 0 ? [corner.values] : []),
        ...(isCut ? [cut] : []),
      ];
    });

    for (let corner = 2; corner < loop.length; corner++) {
      for (const values of [loop[0], loop[corner - 1], loop[corner]]) {
        vertices.push(...values.slice(0, 3));
        normals.push(...values.slice(3));
      }
    }
  }
  return {
    ...shownBody,
    body: {
      ...body,
      normals: new Float32Array(normals),
      triangles: Uint32Array.from(
        { length: vertices.length / 3 },
        (_, index) => index,
      ),
      vertices: new Float32Array(vertices),
    },
  };
}

/** Changes the places of the points of a body, in the axes of the shapes made by code. */
export function moveBody(
  shownBody: NamedBody,
  move: (...point: Point) => Point,
): NamedBody {
  const { body } = shownBody;
  const vertices = Float32Array.from(body.vertices);

  for (let index = 0; index < vertices.length; index += 3) {
    const [x, up, nose] = move(
      vertices[index],
      vertices[index + 2],
      -vertices[index + 1],
    );
    vertices.set([x, -nose, up], index);
  }
  return { ...shownBody, body: { ...body, vertices } };
}
