import {
  AlwaysStencilFunc,
  BackSide,
  type BufferAttribute,
  CanvasTexture,
  Color,
  DecrementWrapStencilOp,
  DoubleSide,
  FrontSide,
  IncrementWrapStencilOp,
  Matrix3,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

import { type Point3 } from '../../../types/Feature';
import { type Body, type Plane } from '../../../types/Model';
import { dot } from '../../../utils/plane';
import { getPlaneMatrix } from './getPlaneMatrix';

/** Size of the pattern of the hatching, in millimetres. */
const HATCHING_SIZE = 3;
const HATCHING_SIZE_PX = 64;

/** Fills what the stencil marks on a plane. */
export function createCap(
  plane: Plane,
  size: number,
  material: MeshBasicMaterial,
): Mesh {
  const geometry = new PlaneGeometry(size, size);
  const repeat = size / HATCHING_SIZE;
  (geometry.attributes.uv as BufferAttribute).applyMatrix3(
    new Matrix3().makeScale(repeat, repeat),
  );

  const cap = new Mesh(geometry, material);
  cap.applyMatrix4(getPlaneMatrix(plane));
  // Each body has its own
  cap.onAfterRender = (renderer) => renderer.clearStencil();

  return cap;
}

/** Two bodies side by side are hatched in opposite directions, as on a drawing. */
export function createCapMaterial(
  color: string,
  isReversed: boolean,
): MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const size = HATCHING_SIZE_PX;
  canvas.width = size;
  canvas.height = size;

  context.fillStyle = new Color(color)
    .lerp(new Color('white'), 0.28)
    .getStyle();
  context.fillRect(0, 0, size, size);
  context.strokeStyle = new Color(color).multiplyScalar(0.3).getStyle();
  context.lineWidth = size / 10;

  if (isReversed) {
    context.setTransform(-1, 0, 0, 1, size, 0);
  }
  // The outer lines fill the corners
  for (const x of [-size, 0, size]) {
    context.moveTo(x - size, 2 * size);
    context.lineTo(x + 2 * size, -size);
  }
  context.stroke();

  const map = new CanvasTexture(canvas);
  map.anisotropy = 8;
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;

  return new MeshBasicMaterial({
    map,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    side: DoubleSide,
    stencilFunc: NotEqualStencilFunc,
    stencilWrite: true,
  });
}

/** Marks where a body is open: more of its back faces than of its front ones are seen. */
export function createStencilMaterials(): MeshBasicMaterial[] {
  return [BackSide, FrontSide].map((side) => {
    const operation =
      side === BackSide ? IncrementWrapStencilOp : DecrementWrapStencilOp;

    return new MeshBasicMaterial({
      colorWrite: false,
      depthTest: false,
      depthWrite: false,
      side,
      stencilFunc: AlwaysStencilFunc,
      stencilWrite: true,
      stencilZPass: operation,
    });
  });
}

/** Segments where a plane goes through the triangles of a body. */
export function getOutline(
  { triangles, vertices }: Body,
  { normal, origin }: Plane,
): number[] {
  const level = dot(normal, origin);
  const getPoint = (corner: number) =>
    [
      ...vertices.subarray(3 * triangles[corner], 3 * triangles[corner] + 3),
    ] as Point3;
  const getHeight = (corner: number) => {
    const start = 3 * triangles[corner];

    return (
      vertices[start] * normal[0] +
      vertices[start + 1] * normal[1] +
      vertices[start + 2] * normal[2] -
      level
    );
  };
  const outline: number[] = [];

  for (let start = 0; start < triangles.length; start += 3) {
    const heights = [
      getHeight(start),
      getHeight(start + 1),
      getHeight(start + 2),
    ];
    for (let from = 0; from < 3; from++) {
      const to = (from + 1) % 3;

      // A triangle is crossed on none of its sides, or on two of them
      if (heights[from] > 0 !== heights[to] > 0) {
        const point = getPoint(start + from);
        const ratio = heights[from] / (heights[from] - heights[to]);

        outline.push(
          ...point.map(
            (value, axis) =>
              value + (getPoint(start + to)[axis] - value) * ratio,
          ),
        );
      }
    }
  }
  return outline;
}
