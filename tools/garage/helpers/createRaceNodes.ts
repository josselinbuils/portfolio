import {
  Box3,
  type BufferGeometry,
  DoubleSide,
  Ray,
  Triangle,
  Vector3,
} from 'three';
import { type MeshBVH } from 'three-mesh-bvh';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

import { type ShownBody } from '@/apps/CAD/components/Viewport/helpers/Scene3D';

import { bakeLight, createDirections, createTree } from './bakeLight';
import { type VehicleNode } from './createGlb';
import { createParts, FROM_CAD } from './createParts';
import { type MaterialColors } from './materials';

export type NamedBody = ShownBody & { name: string };

/** In millimetres, what goes past the sides of the tyres. */
const AXLE_MARGIN = new Vector3(40, 0, 0);
/** Nobody rides with it. */
const SIDE_STAND = /side stand/i;
/** In millimetres. */
const SIZE_MIN = 14;

/** The glass of the lamps would hide them. */
const DARK_GLASS = /flyscreen|windscreen|window/i;
const TURNING =
  /\bcap\b|abs ring|button|disc|emblem|\bhub\b|\bnut\b|\brim\b|spoke|sprocket|tyre|valve/i;
const TYRE = /^tyre | tyre$/i;

/** Nobody looks from below. */
const VIEWS = createDirections(100).filter(({ y }) => y > -0.12);

/** Only what can be seen from outside, with the wheels apart. */
export function createRaceNodes(
  bodies: NamedBody[],
  materialColors: MaterialColors,
  floor: Float32Array,
): VehicleNode[] {
  const chassis = { hub: new Vector3(), name: 'body' };
  const wheels = bodies
    .filter(({ name }) => TYRE.test(name))
    .map((tyre) => {
      const box = getBox(tyre);

      return {
        box: box.clone().expandByVector(AXLE_MARGIN),
        hub: box.getCenter(new Vector3()).applyMatrix4(FROM_CAD),
        name: /front/i.test(tyre.name) ? 'wheel front' : 'wheel rear',
      };
    });
  const groups = Map.groupBy(
    bodies.filter(
      (body) =>
        getBox(body).getSize(new Vector3()).length() >= SIZE_MIN &&
        !SIDE_STAND.test(body.name) &&
        (body.look.material !== 'glass' || DARK_GLASS.test(body.name)),
    ),
    (body) => {
      const center = getBox(body).getCenter(new Vector3());

      return (
        (TURNING.test(body.name) &&
          wheels.find(({ box }) => box.containsPoint(center))) ||
        chassis
      );
    },
  );
  const nodes = [...groups].map(([{ hub, name }, group]) => ({
    name,
    parts: createParts(group, materialColors, {
      errorMax: 4,
      errorRatio: 0.02,
      glass: 'darkGlass',
      normalWeight: 0.6,
    }),
    position: hub,
  }));
  const parts = nodes.flatMap((node) => node.parts);
  const tree = createTree(parts);

  parts.forEach((part) => {
    part.geometry = removeHiddenTriangles(part.geometry, tree);
  });
  bakeLight(parts, floor);
  nodes.forEach((node) =>
    node.parts.forEach(({ geometry }) =>
      geometry.translate(-node.position.x, -node.position.y, -node.position.z),
    ),
  );
  return nodes;
}

function getBox({ body }: ShownBody): Box3 {
  return new Box3().setFromArray(body.vertices);
}

function removeHiddenTriangles(
  geometry: BufferGeometry,
  tree: MeshBVH,
): BufferGeometry {
  const ray = new Ray();
  const triangle = new Triangle();
  const indices = Array.from(geometry.index!.array);
  const isSeen = Array.from({ length: indices.length / 3 }, (_, index) => {
    const [a, b, c] = indices.slice(3 * index, 3 * index + 3);

    triangle.setFromAttributeAndIndices(geometry.attributes.position, a, b, c);

    return VIEWS.some((direction) => {
      // From anywhere on it
      ray.origin
        .lerpVectors(triangle.b, triangle.c, Math.random())
        .lerp(triangle.a, 1 - Math.sqrt(Math.random()))
        .addScaledVector(direction, 0.0025);
      ray.direction.copy(direction);

      return !tree.raycastFirst(ray, DoubleSide);
    });
  });

  geometry.setIndex(
    indices.filter((_, index) => isSeen[Math.floor(index / 3)]),
  );
  return mergeVertices(geometry);
}
