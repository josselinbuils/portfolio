import { type Point2, type SketchShape } from '../types/Feature';

const CIRCLE_SEGMENTS = 64;
/** Two ends closer than this meet. */
const GAP_MAX = 1e-3;

/**
 * Closed shapes of a sketch: the lines whose ends meet form polylines, the
 * others are left out, like the construction ones and what only follows a body.
 */
export function getClosedShapes(sketchShapes: SketchShape[]): SketchShape[] {
  const shapes = sketchShapes.filter(
    ({ construction, source }) => !construction && !source,
  );
  const closedShapes = shapes.filter(({ type }) => type !== 'line');
  let lines = removeOpenLines(
    shapes.flatMap((shape) => (shape.type === 'line' ? [shape.points] : [])),
  );

  while (lines.length > 0) {
    const path = [lines[0]];
    let start = -1;

    // There is always a next line, so it ends up on a point already seen
    while (start < 0) {
      const [, end] = path[path.length - 1];
      const next = lines.find(
        (line) =>
          !path.some((other) => isSameLine(other, line)) &&
          line.some((point) => isSamePoint(point, end)),
      )!;
      const [nextStart, nextEnd] = next;
      const line = isSamePoint(nextStart, end) ? next : [nextEnd, nextStart];

      path.push(line);
      start = path.findIndex(([point]) => isSamePoint(point, line[1]));
    }
    const loop = path.slice(start);

    closedShapes.push({
      points: loop.map(([point]) => point),
      type: 'polyline',
    });
    lines = removeOpenLines(
      lines.filter((line) => !loop.some((other) => isSameLine(other, line))),
    );
  }
  const getRank = (closedShape: SketchShape) =>
    shapes.findIndex(
      (shape) =>
        shape === closedShape ||
        (shape.type === 'line' &&
          shape.points.every((point) =>
            getOutline(closedShape).some((other) => isSamePoint(other, point)),
          )),
    );

  // In the order they were drawn, so that a new shape does not renumber them
  return closedShapes.sort((a, b) => getRank(a) - getRank(b));
}

/** Closed shapes to fill when none was picked. */
export function getDefaultProfiles(closedShapes: SketchShape[]): number[] {
  return getNestingDepths(closedShapes).flatMap((depth, index) =>
    depth % 2 === 0 ? [index] : [],
  );
}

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
    case 'line':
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

function isSameLine(line: Point2[], other: Point2[]): boolean {
  return line.every((point) => other.some((end) => isSamePoint(end, point)));
}

function isSamePoint([ax, ay]: Point2, [bx, by]: Point2): boolean {
  return Math.hypot(ax - bx, ay - by) < GAP_MAX;
}

/** Leaves the lines that have another one at each end. */
function removeOpenLines(lines: Point2[][]): Point2[][] {
  const kept = lines.filter((line, index) =>
    line.every((point) =>
      lines.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          !isSameLine(other, line) &&
          other.some((end) => isSamePoint(end, point)),
      ),
    ),
  );
  return kept.length < lines.length ? removeOpenLines(kept) : kept;
}
