import { type Point3, type SketchShape } from '@/apps/CADEditor/types/Feature';
import { type Plane } from '@/apps/CADEditor/types/Model';
import { add, cross, worldToPlane } from '@/apps/CADEditor/utils/plane';

import { type FusionSketch, type FusionStepOf } from '../types/FusionTimeline';
import { closeGaps } from './closeGaps';
import { type Conversion } from './Conversion';
import { convertConstraints } from './convertConstraints';
import { createEdgeFollower } from './createEdgeFollower';
import { toPoint } from './geometry';
import { locatePlane } from './locatePlane';
import { type SketchSpace, toSketchShape } from './toSketchShape';

export type ConvertedSketch = SketchSpace & {
  /** Of the feature. */
  id: string;
  /** Position of the shape of each curve, by its name in Fusion. */
  indexes: ReadonlyMap<string, number>;
  /** The one of Fusion: CADEditor may see the sketch from the other side. */
  normal: Point3;
};

/** The whole sketch, even what no feature uses. */
export async function convertSketch(
  conversion: Conversion,
  step: FusionStepOf<'Sketch'>,
): Promise<void> {
  const { index, sketch } = step;
  const { curves, points, referencePlane, xDirection, yDirection } = sketch;

  if (curves.length === 0) {
    throw new Error('nothing is drawn in it');
  }
  const normal = cross(xDirection, yDirection);
  const { offset, plane, support } = locatePlane(
    conversion,
    normal,
    toPoint(sketch.origin),
    referencePlane?.type === 'BRepFace' ? referencePlane : undefined,
  );
  const space = createSpace(sketch, support);
  const followEdge = createEdgeFollower(conversion, support);
  const indexes = new Map<string, number>();
  const positions = new Map(points.map((point) => [point.id, point.geometry]));
  const convertedShapes: SketchShape[] = [];

  curves.forEach((curve) => {
    const { fitPoints = [], geometry, id, isConstruction } = curve;
    const shape = toSketchShape(
      geometry,
      fitPoints.map((pointId) => positions.get(pointId)!),
      space,
    );

    if (shape) {
      const drawnShape = isConstruction
        ? { ...shape, construction: true }
        : shape;
      indexes.set(
        id,
        convertedShapes.push(followEdge(curve, shape) ?? drawnShape) - 1,
      );
    } else {
      conversion.addNote(step, `the curve ${id} is left out`);
    }
  });
  const shapes = closeGaps(convertedShapes);
  const id = await conversion.add({
    constraints: convertConstraints(sketch, shapes, indexes, space),
    offset,
    plane,
    shapes,
    type: 'sketch',
  });
  conversion.sketches.set(index, { ...space, id, indexes, normal });
}

function createSpace(
  { origin, xDirection, yDirection }: FusionSketch,
  support: Plane,
): SketchSpace {
  const toWorld = ([x, y]: Point3) =>
    toPoint(add(add(origin, xDirection, x), yDirection, y));

  return {
    support,
    toPlane: (point) => worldToPlane(support, toWorld(point)),
    toWorld,
  };
}
