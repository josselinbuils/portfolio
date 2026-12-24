import { type Point2, type SketchShape } from '../types/Feature';

const CIRCLE_SEGMENTS = 64;

/**
 * Number of shapes each shape is inside of. Odd ones are holes: a circle inside
 * a rectangle cuts it.
 */
export function getNestingDepths(shapes: SketchShape[]): number[] {
  const outlines = shapes.map(getOutline);

  return outlines.map(
    (outline, index) =>
      outlines.filter(
        (other, otherIndex) =>
          otherIndex !== index &&
          outline.every((point) => isInside(point, other)),
      ).length,
  );
}

export function getOutline(shape: SketchShape): Point2[] {
  switch (shape.type) {
    case 'circle':
      return Array.from({ length: CIRCLE_SEGMENTS }, (_, index) => {
        const angle = (index / CIRCLE_SEGMENTS) * 2 * Math.PI;
        const radius = shape.diameter / 2;
        return [
          shape.x + radius * Math.cos(angle),
          shape.y + radius * Math.sin(angle),
        ];
      });
    case 'polyline':
      return shape.points;
    case 'rectangle': {
      const dx = shape.width / 2;
      const dy = shape.height / 2;
      return [
        [shape.x - dx, shape.y - dy],
        [shape.x + dx, shape.y - dy],
        [shape.x + dx, shape.y + dy],
        [shape.x - dx, shape.y + dy],
      ];
    }
  }
}

/** Even-odd rule. */
export function isInside([x, y]: Point2, outline: Point2[]): boolean {
  let inside = false;

  outline.forEach(([ax, ay], index) => {
    const [bx, by] = outline.at(index - 1) as Point2;

    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      inside = !inside;
    }
  });
  return inside;
}
