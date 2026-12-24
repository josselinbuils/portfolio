import {
  type BufferGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Path,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { type LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

import { type Point2, type SketchShape } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { getPlaneAxes } from '../../../utils/plane';
import {
  getNestingDepths,
  getOutline,
  isInside,
} from '../../../utils/sketchProfile';

const fillMaterial = new MeshBasicMaterial({
  color: '#4fb3ff',
  depthWrite: false,
  opacity: 0.16,
  side: DoubleSide,
  transparent: true,
});

/** Outlines and filled profile of a sketch, placed on its plane. */
export function createSketchObject(
  plane: Plane,
  shapes: SketchShape[],
  getMaterial: (index: number) => LineMaterial,
): Group {
  const group = new Group();
  const { x, y } = getPlaneAxes(plane);

  group.add(
    ...shapes.map(
      (shape, index) =>
        new LineSegments2(createOutline(shape), getMaterial(index)),
    ),
    new Mesh(createFill(shapes), fillMaterial),
  );
  group.applyMatrix4(
    new Matrix4()
      .makeBasis(
        new Vector3(...x),
        new Vector3(...y),
        new Vector3(...plane.normal),
      )
      .setPosition(...plane.origin),
  );

  return group;
}

function createFill(shapes: SketchShape[]): BufferGeometry {
  const depths = getNestingDepths(shapes);
  const outlines = shapes.map(getOutline);

  return new ShapeGeometry(
    outlines.flatMap((outline, index) => {
      if (depths[index] % 2 !== 0) {
        return [];
      }
      const shape = new Shape(toVectors(outline));

      outlines.forEach((hole, holeIndex) => {
        if (
          depths[holeIndex] === depths[index] + 1 &&
          isInside(hole[0], outline)
        ) {
          shape.holes.push(new Path(toVectors(hole)));
        }
      });

      return [shape];
    }),
  );
}

function createOutline(shape: SketchShape): LineSegmentsGeometry {
  const outline = getOutline(shape);

  return new LineSegmentsGeometry().setPositions(
    outline.flatMap((point, index) => [
      ...(outline.at(index - 1) as Point2),
      0,
      ...point,
      0,
    ]),
  );
}

function toVectors(points: Point2[]): Vector2[] {
  return points.map((point) => new Vector2(...point));
}
