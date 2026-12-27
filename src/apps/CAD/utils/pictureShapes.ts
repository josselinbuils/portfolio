import {
  type PictureOutline,
  type Point2,
  type SketchShape,
} from '../types/Feature';
import { createClosedShape, type Side } from './sketchSides';
import { type Controls, getSplineControls } from './spline';

type Picture = Extract<SketchShape, { type: 'picture' }>;

const cache = new WeakMap<Picture, SketchShape[]>();

/** Closed shapes that a picture is made of, where it is in the sketch. */
export function getPictureShapes(picture: Picture): SketchShape[] {
  const shapes =
    cache.get(picture) ??
    picture.outlines.map((outline) => createShape(outline, picture));
  cache.set(picture, shapes);

  return shapes;
}

function createShape(
  { corners, points: outlinePoints }: PictureOutline,
  { points: [[startX, startY], [endX, endY]] }: Picture,
): SketchShape {
  const [dx, dy] = [endX - startX, endY - startY];
  const points = outlinePoints.map(([x, y]): Point2 => [
    startX + x * dx - y * dy,
    startY + x * dy + y * dx,
  ]);

  if (corners.length === 0) {
    return createClosedShape(
      toSides([...points, points[0]], getSplineControls(points, true)),
    );
  }
  return createClosedShape(
    corners.flatMap((corner, index) => {
      const end = corners.at(index + 1);
      const part =
        end === undefined
          ? [...points.slice(corner), ...points.slice(0, corners[0] + 1)]
          : points.slice(corner, end + 1);

      return toSides(part, part.length > 2 ? getSplineControls(part) : []);
    }),
  );
}

function toSides(points: Point2[], controls: Controls[]): Side[] {
  return points.slice(1).map((point, index) => ({
    controls: controls.at(index),
    height: 0,
    points: [points[index], point],
  }));
}
