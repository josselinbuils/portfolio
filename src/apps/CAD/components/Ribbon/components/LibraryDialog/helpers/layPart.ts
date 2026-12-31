import {
  Box3,
  type BufferGeometry,
  Color,
  EdgesGeometry,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { BODY_COLORS } from '../../../../../constants';
import { type Point3 } from '../../../../../types/Feature';
import { type ShownBody } from '../../../../Viewport/helpers/Scene3D';

export type LaidPart = {
  /** One for each color, around the origin. */
  bodies: ShownBody[];
  /** In millimetres, the longest side first. */
  size: Point3;
};

/** Between two faces, in degrees. */
const EDGE_ANGLE = 28;
/** Of a gray, between its red, green and blue. */
const MAX_GRAY_GAP = 0.1;
/** How much smaller the triangles can make a round part. */
const SIZE_TOLERANCE = 0.003;

/** On its largest side, with its longest one along the X axis. */
export function layPart(part: Object3D): LaidPart {
  part.updateMatrixWorld(true);
  const box = new Box3().setFromObject(part);
  const size = box.getSize(new Vector3()).toArray();
  const order = [0, 1, 2].sort((a, b) => size[b] - size[a]);
  const [x, , z] = order.map((axis) => new Vector3().setComponent(axis, 1));
  const lay = new Matrix4()
    .makeBasis(x, z.clone().cross(x), z)
    .invert()
    .multiply(new Matrix4().setPosition(box.getCenter(new Vector3()).negate()));
  const geometries = new Map<string, BufferGeometry[]>();

  part.traverse((object) => {
    if (object instanceof Mesh) {
      const { geometry, material, matrixWorld } = object as Mesh<
        BufferGeometry,
        MeshStandardMaterial
      >;
      const color = getColor(material.color);
      const laid = geometry
        .clone()
        .applyMatrix4(lay.clone().multiply(matrixWorld));
      geometries.set(color, [...(geometries.get(color) ?? []), laid]);
    }
  });

  return {
    bodies: [...geometries].map(([color, list], index) => ({
      body: createBody(color, mergeGeometries(list)),
      index,
      look: {
        // On its own, the color changes from a size to another
        color: geometries.size > 1 ? color : BODY_COLORS[0],
        material: 'plastic',
      },
    })),
    size: order.map((axis) => roundSize(size[axis])) as Point3,
  };
}

function createBody(id: string, geometry: BufferGeometry): ShownBody['body'] {
  const { normal, position } = geometry.attributes;

  return {
    edges: [],
    faces: [],
    id,
    lines: new EdgesGeometry(geometry, EDGE_ANGLE).attributes.position
      .array as Float32Array,
    normals: normal.array as Float32Array,
    triangles: new Uint32Array(geometry.index!.array),
    vertices: position.array as Float32Array,
  };
}

/** The grays of the catalogue are nearly white: they become shades of the color of the bodies. */
function getColor(color: Color): string {
  const values = color.toArray();
  const lightness = Math.max(...values);
  const shownColor =
    lightness - Math.min(...values) < MAX_GRAY_GAP
      ? new Color(BODY_COLORS[0]).multiplyScalar(lightness)
      : color;

  return `#${shownColor.getHexString()}`;
}

function roundSize(value: number): number {
  const rounded = Math.round(value * 10) / 10;

  return Math.abs(rounded - value) < SIZE_TOLERANCE * value
    ? rounded
    : Math.round(value * 100) / 100;
}
