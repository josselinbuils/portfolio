import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  MathUtils,
  Matrix4,
  Vector3,
} from 'three';
import {
  mergeGeometries,
  mergeVertices,
} from 'three/addons/utils/BufferGeometryUtils.js';

import { type ShownBody } from '@/apps/CAD/components/Viewport/helpers/Scene3D';

import { type MaterialColors, type MaterialName } from './materials';

/** What is made of the same material. */
export type Part = {
  /** In metres, with the color of each vertex, and where it is in the picture. */
  geometry: BufferGeometry;
  material: MaterialName;
  /** What is drawn on it. */
  picture?: HTMLCanvasElement;
};

/** Its material is the one of its color, unless it is given. */
type PartBody = ShownBody & { material?: MaterialName };

type Simplification = {
  /** In millimetres, between the surfaces and the simplified ones. */
  errorMax: number;
  /** Of the error, compared to the size of the body. */
  errorRatio: number;
  glass?: MaterialName;
  /** Of the errors on how the surfaces face, compared to the ones on where they are. */
  normalWeight: number;
};

const ERROR_MIN = 0.12;
/** In millimetres, between points that are the same. */
const WELDING_DISTANCE = 0.02;

/** To metres, with the top towards +y and the nose towards +z. */
export const FROM_CAD = new Matrix4()
  .makeRotationX(-Math.PI / 2)
  .scale(new Vector3(0.001, 0.001, 0.001));

await MeshoptSimplifier.ready;

/** Simplifies the bodies, and merges them by material. */
export function createParts(
  bodies: PartBody[],
  materialColors: MaterialColors,
  simplification: Simplification,
): Part[] {
  const { glass = 'glass' } = simplification;
  const names = Object.keys(materialColors) as MaterialName[];
  const groups = Map.groupBy(
    bodies,
    ({ look, material }) =>
      material ??
      (look.material === 'glass'
        ? glass
        : (names.find((name) =>
            materialColors[name]?.includes(look.color.toLowerCase()),
          ) ?? 'body')),
  );

  return [...groups].map(([material, group]) => ({
    geometry: mergeGeometries(
      group.map((shownBody) => createGeometry(shownBody, simplification)),
    ).applyMatrix4(FROM_CAD),
    material,
  }));
}

/** Removes the vertices that are the least useful, up to an error in the unit of the geometry. */
export function simplify(
  geometry: BufferGeometry,
  error: number,
  normalWeight: number,
): BufferGeometry {
  const { normal, position } = geometry.attributes;
  const weight = error * normalWeight;
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(geometry.index!.array),
    position.array as Float32Array,
    3,
    normal.array as Float32Array,
    3,
    [weight, weight, weight],
    null,
    0,
    error,
    ['ErrorAbsolute', 'Prune'],
  );
  geometry.setIndex(new BufferAttribute(indices, 1));

  // Also removes the vertices that are not used anymore
  return mergeVertices(geometry);
}

function createGeometry(
  { body, look }: ShownBody,
  { errorMax, errorRatio, normalWeight }: Simplification,
): BufferGeometry {
  const geometry = mergeVertices(
    new BufferGeometry()
      .setAttribute('normal', new BufferAttribute(body.normals, 3))
      .setAttribute('position', new BufferAttribute(body.vertices, 3))
      .setIndex(new BufferAttribute(body.triangles, 1)),
    WELDING_DISTANCE,
  );
  geometry.computeBoundingBox();

  const size = geometry.boundingBox!.getSize(new Vector3()).length();
  const { b, g, r } = new Color(look.color);
  const colors = new Float32Array(4 * geometry.attributes.position.count);

  for (let index = 0; index < colors.length; index += 4) {
    // The alpha is the part of the light that gets there
    colors.set([r, g, b, 1], index);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 4));

  return simplify(
    geometry,
    MathUtils.clamp(size * errorRatio, ERROR_MIN, errorMax),
    normalWeight,
  );
}
