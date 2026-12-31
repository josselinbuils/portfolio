import { type Point2, type Point3 } from '../../../../../../../types/Feature';

export type SizeLine = {
  ends: Point2[];
  /** What the ends measure. */
  from: Point2[];
  label: Point2;
  value: number;
};

/** All in pixels. */
const DISTANCE = 28;
const LABEL_DISTANCE: Point2 = [34, 18];
/** Below, the part is seen from its end. */
const MIN_LENGTH = 12;

/** The sizes of a box around the origin, beside its outline on the screen. */
export function getSizeLines(
  size: Point3,
  project: (point: Point3) => Point2,
): SizeLine[] {
  const center = project([0, 0, 0]);

  return size.flatMap((value, axis) => {
    const edges = [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ].map((sides) =>
      [-1, 1].map((end) => {
        const corner = sides.toSpliced(axis, 0, end);
        return project(
          corner.map((side, index) => (side * size[index]) / 2) as Point3,
        );
      }),
    );
    const [[start, stop]] = edges;
    const length = Math.hypot(stop[0] - start[0], stop[1] - start[1]);

    if (length < MIN_LENGTH) {
      return [];
    }
    const normal = [
      (start[1] - stop[1]) / length,
      (stop[0] - start[0]) / length,
    ];
    const outline = edges
      .map((edge) => {
        const middle = getMiddle(edge);
        const offset =
          (middle[0] - center[0]) * normal[0] +
          (middle[1] - center[1]) * normal[1];

        return { edge, middle, offset };
      })
      .sort((a, b) => a.offset - b.offset);
    // The lowest of the two edges that nothing goes past
    const { edge, middle, offset } = [outline[0], outline[3]].sort(
      (a, b) => b.middle[1] - a.middle[1],
    )[0];
    const side = Math.sign(offset) || 1;
    const move = ([x, y]: Point2, distanceX: number, distanceY: number) =>
      [
        x + side * normal[0] * distanceX,
        y + side * normal[1] * distanceY,
      ] as Point2;

    return [
      {
        ends: edge.map((end) => move(end, DISTANCE, DISTANCE)),
        from: edge,
        label: move(
          middle,
          DISTANCE + LABEL_DISTANCE[0],
          DISTANCE + LABEL_DISTANCE[1],
        ),
        value,
      },
    ];
  });
}

function getMiddle([[x1, y1], [x2, y2]]: Point2[]): Point2 {
  return [(x1 + x2) / 2, (y1 + y2) / 2];
}
