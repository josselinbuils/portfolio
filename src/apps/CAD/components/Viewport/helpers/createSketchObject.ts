import {
  type BufferGeometry,
  Group,
  type Material,
  Mesh,
  Path,
  Shape,
  ShapeGeometry,
  Vector2,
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
import { getPictureShapes } from '../../../utils/pictureShapes';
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
import { getFilledOutlines, groupOutlines } from '../../../utils/sketchProfile';
import { getPlaneMatrix } from './getPlaneMatrix';

export type SketchFill = {
  material: Material;
  /** Areas to fill, all of them except the holes by default. */
  profiles?: number[];
};

/** Outlines and filled profile of a sketch, placed on its plane. */
export function createSketchObject(
  plane: Plane,
  sketch: SketchContent,
  fills: SketchFill[],
  /** Undefined for what is not shown. */
  getMaterial: (part: SketchPart) => LineMaterial | undefined,
): Group {
  const group = new Group();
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
    ...shapes.flatMap((shape, index) =>
      shape.type === 'picture'
        ? getPictureShapes(shape)
            .map(getOutline)
            .map((outline) => ({
              part: { index: 0, kind: 'shape', shape: index } as SketchPart,
              points: [...outline, outline[0]],
            }))
        : [],
    ),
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
    ...lines.flatMap(({ part, points }) => {
      const material = getMaterial(part);

      return material
        ? [
            new LineSegments2(
              createLine(points),
              material,
            ).computeLineDistances(),
          ]
        : [];
    }),
    ...fills.map(
      ({ material, profiles }) =>
        new Mesh(createFill(sketch, profiles), material),
    ),
  );
  group.applyMatrix4(getPlaneMatrix(plane));

  return group;
}

function createFill(
  sketch: SketchContent,
  profiles?: number[],
): BufferGeometry {
  return new ShapeGeometry(
    groupOutlines(getFilledOutlines(sketch, profiles).shapes).map(
      ({ holes, outline }) => {
        const shape = new Shape(toVectors(getOutline(outline)));
        shape.holes.push(
          ...holes.map((hole) => new Path(toVectors(getOutline(hole)))),
        );

        return shape;
      },
    ),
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

  const isClosed =
    shape.type === 'circle' || (shape.type === 'spline' && shape.isClosed);

  return isClosed ? [...outline, outline[0]] : outline;
}

function toVectors(points: Point2[]): Vector2[] {
  return points.map((point) => new Vector2(...point));
}
