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
  type SketchContent,
  type SketchEntity,
  type SketchShape,
} from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { getPlaneAxes } from '../../../utils/plane';
import {
  getEnds,
  getEntities,
  getEntityType,
  getOutline,
} from '../../../utils/sketchEntities';
import {
  type Fillet,
  getFillets,
  getShortenedEnds,
  type SketchPart,
} from '../../../utils/sketchFillets';
import {
  getClosedShapes,
  getDefaultProfiles,
  getNestingDepths,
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
  sketch: SketchContent,
  fills: SketchFill[],
  getMaterial: (part: SketchPart) => LineMaterial,
): Group {
  const group = new Group();
  const { x, y } = getPlaneAxes(plane);
  const { shapes } = sketch;
  const fillets = getFillets(sketch);
  const lines = [
    ...shapes
      .flatMap(getEntities)
      .filter(({ kind }) => kind === 'edge')
      .map((edge) => ({
        part: edge as SketchPart,
        points: getEdgePoints(shapes, edge, fillets),
      })),
    ...fillets.map((fillet) => ({
      part: fillet,
      points: getOutline({
        height: fillet.height,
        points: fillet.ends,
        type: 'arc',
      }),
    })),
  ];

  group.add(
    ...lines.map(({ part, points }) =>
      new LineSegments2(
        createLine(points),
        getMaterial(part),
      ).computeLineDistances(),
    ),
    ...fills.map(
      ({ material, profiles }) =>
        new Mesh(createFill(sketch, profiles), material),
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

function createFill(
  sketch: SketchContent,
  profiles?: number[],
): BufferGeometry {
  const shapes = getClosedShapes(sketch);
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

function createLine(points: Point2[]): LineSegmentsGeometry {
  return new LineSegmentsGeometry().setPositions(
    points
      .slice(1)
      .flatMap((point, index) => [...points[index], 0, ...point, 0]),
  );
}

function getEdgePoints(
  shapes: SketchShape[],
  edge: SketchEntity,
  fillets: Fillet[],
): Point2[] {
  const shape = shapes[edge.shape];

  if (getEntityType(shapes, edge) === 'line') {
    return getShortenedEnds(getEnds(shapes, edge), edge, fillets);
  }
  const outline = getOutline(shape);

  return shape.type === 'circle' ? [...outline, outline[0]] : outline;
}

function toVectors(points: Point2[]): Vector2[] {
  return points.map((point) => new Vector2(...point));
}
