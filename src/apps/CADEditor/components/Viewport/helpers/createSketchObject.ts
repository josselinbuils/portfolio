import {
  type BufferGeometry,
  Group,
  type Material,
  Matrix4,
  Mesh,
  Path,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { type LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

import {
  type Point2,
  type SketchEntity,
  type SketchShape,
} from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { getPlaneAxes } from '../../../utils/plane';
import { getEnds, getEntities } from '../../../utils/sketchEntities';
import {
  getClosedShapes,
  getDefaultProfiles,
  getNestingDepths,
  getOutline,
  isInside,
} from '../../../utils/sketchProfile';

export type SketchFill = {
  material: Material;
  /** Closed shapes to fill, all of them except the holes by default. */
  profiles?: number[];
};

/** Outlines and filled profile of a sketch, placed on its plane. */
export function createSketchObject(
  plane: Plane,
  shapes: SketchShape[],
  fills: SketchFill[],
  getMaterial: (edge: SketchEntity) => LineMaterial,
): Group {
  const group = new Group();
  const { x, y } = getPlaneAxes(plane);

  group.add(
    ...shapes.flatMap((shape, index) =>
      getEntities(shape, index)
        .filter(({ kind }) => kind === 'edge')
        .map((edge) =>
          new LineSegments2(
            createEdge(shapes, edge),
            getMaterial(edge),
          ).computeLineDistances(),
        ),
    ),
    ...fills.map(
      ({ material, profiles }) =>
        new Mesh(createFill(shapes, profiles), material),
    ),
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

function createEdge(
  shapes: SketchShape[],
  edge: SketchEntity,
): LineSegmentsGeometry {
  const shape = shapes[edge.shape];
  const outline = getOutline(shape);
  const segments =
    shape.type === 'circle'
      ? outline.map((point, index) => [outline.at(index - 1) as Point2, point])
      : [getEnds(shapes, edge)];

  return new LineSegmentsGeometry().setPositions(
    segments.flat().flatMap((point) => [...point, 0]),
  );
}

function createFill(
  sketchShapes: SketchShape[],
  profiles?: number[],
): BufferGeometry {
  const shapes = getClosedShapes(sketchShapes);
  const depths = getNestingDepths(shapes);
  const outlines = shapes.map(getOutline);
  const filled = profiles ?? getDefaultProfiles(shapes);

  return new ShapeGeometry(
    outlines.flatMap((outline, index) => {
      if (!filled.includes(index)) {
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

function toVectors(points: Point2[]): Vector2[] {
  return points.map((point) => new Vector2(...point));
}
