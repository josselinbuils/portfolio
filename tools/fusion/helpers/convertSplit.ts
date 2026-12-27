import {
  type FeatureOf,
  type Point2,
  type Point3,
  type SketchShape,
} from '@/apps/CADEditor/types/Feature';
import { type Plane } from '@/apps/CADEditor/types/Model';
import { worldToPlane } from '@/apps/CADEditor/utils/plane';

import {
  type FusionBody,
  type FusionExtentEntity,
  type FusionStepOf,
} from '../types/FusionTimeline';
import { type Conversion } from './Conversion';
import { copyBody } from './convertBodies';
import { getPosition } from './convertExtent';
import { getOffsetFrom, toPoint } from './geometry';
import { locatePlane } from './locatePlane';

/** Around what is cut. */
const MARGIN = 10;

/** Copies the body, then removes from each one what is on a side of the plane. */
export async function convertSplit(
  conversion: Conversion,
  { bodies, inputs }: FusionStepOf<'SplitBodyFeature'>,
): Promise<void> {
  const { splitBodies, splittingTool } = inputs;
  const pieces = bodies ?? [];
  const normal = getNormal(splittingTool);

  if (splitBodies.length > 1 || pieces.length !== 2 || !normal) {
    throw new Error('only a body cut in two by a plane is converted');
  }
  const { id, shape } = conversion.getBody(splitBodies[0].name);
  const { support, ...plane } = locatePlane(
    conversion,
    normal,
    getPosition(splittingTool),
    splittingTool.type === 'BRepFace' ? splittingTool : undefined,
  );
  const copyId = await copyBody(conversion, id);
  const sketchId = await conversion.add({
    ...plane,
    shapes: [createCover(shape.boundingBox.bounds, support)],
    type: 'sketch',
  });

  for (const piece of pieces) {
    const targetId = piece.name === splitBodies[0].name ? id : copyId;

    await conversion.add({
      distance: isInFront(piece, support) ? -MARGIN : MARGIN,
      operation: 'cut',
      sketchId,
      targetId,
      throughAll: true,
      type: 'extrude',
    } satisfies Omit<FeatureOf<'extrude'>, 'id' | 'name'>);
    conversion.bodyIds.set(piece.name, targetId);
  }
}

/** Rectangle that hides a box seen from above a plane. */
function createCover([min, max]: [Point3, Point3], plane: Plane): SketchShape {
  const corners = [min, max].flatMap(([x]) =>
    [min, max].flatMap(([, y]) =>
      [min, max].map(([, , z]) => worldToPlane(plane, [x, y, z])),
    ),
  );
  const [[left, right], [bottom, top]] = [0, 1].map((axis): Point2 => {
    const values = corners.map((corner) => corner[axis]);

    return [
      Math.floor(Math.min(...values) - MARGIN),
      Math.ceil(Math.max(...values) + MARGIN),
    ];
  });
  return {
    height: top - bottom,
    type: 'rectangle',
    width: right - left,
    x: (left + right) / 2,
    y: (bottom + top) / 2,
  };
}

/** Undefined when it is not flat. */
function getNormal(entity: FusionExtentEntity): Point3 | null | undefined {
  switch (entity.type) {
    case 'BRepFace':
      return entity.geometry.type === 'Plane' ? entity.normal : undefined;
    case 'BRepVertex':
      return;
    case 'ConstructionPlane':
      return entity.geometry.normal;
  }
}

/** Whether a piece is on the side that the plane faces. */
function isInFront(
  { boundingBox: { max, min } }: FusionBody,
  { normal, origin }: Plane,
): boolean {
  const offsets = [min, max].map((corner) =>
    getOffsetFrom(toPoint(corner), origin, normal),
  );
  return offsets[0] + offsets[1] > 0;
}
