import {
  type Point2,
  type SketchShape,
  type SketchSize,
} from '../../../types/Feature';
import { getArc, getArcPoint } from '../../../utils/arc';
import { getEntityType, getRadius } from '../../../utils/sketchEntities';
import { type Fillet } from '../../../utils/sketchFillets';
import {
  getAnchor,
  getDirection,
  getSizeEnds,
  isAngle,
  isFillet,
  measure,
} from '../../../utils/sketchSizes';

const ARC_SEGMENTS = 24;

export type SizeDrawing = {
  /** Lines that link what is measured to the main line. */
  extensions: Point2[][];
  label: Point2;
  /** Line or arc, with an arrow at each end. */
  main: Point2[];
};

export function drawSize(
  shapes: SketchShape[],
  size: SketchSize,
  fillets: Fillet[],
): SizeDrawing {
  const anchor = getAnchor(shapes, size);
  const label = move(anchor, size.offset);
  const [first] = size.entities;
  const distance = Math.hypot(...size.offset);

  if (isAngle(size)) {
    const direction = getDirection(shapes, first);
    const turn = measure(shapes, size);
    const middle = Math.atan2(direction[1], direction[0]) + toRadians(turn / 2);
    // The text may be in the opposite angle
    const side =
      Math.cos(middle) * size.offset[0] + Math.sin(middle) * size.offset[1];
    const start = middle - toRadians(turn / 2) + (side < 0 ? Math.PI : 0);
    const main = Array.from({ length: ARC_SEGMENTS + 1 }, (_, index) => {
      const angle = start + toRadians((turn * index) / ARC_SEGMENTS);

      return move(anchor, [
        distance * Math.cos(angle),
        distance * Math.sin(angle),
      ]);
    });

    return {
      extensions: [
        [anchor, main[0]],
        [anchor, main[ARC_SEGMENTS]],
      ],
      label,
      main,
    };
  }

  if (isFillet(size)) {
    const { ends, height } =
      fillets.find((fillet) => fillet.size === size) ?? {};

    return {
      extensions: [],
      label,
      main: [
        label,
        ends && height ? getArcPoint(getArc(ends, height), 0.5) : anchor,
      ],
    };
  }

  if (size.entities.length === 1 && getEntityType(shapes, first) === 'circle') {
    const radius = getRadius(shapes, first);
    const [x, y] = size.offset.map(
      (value) => (value * radius) / (distance || 1),
    );
    const end = move(anchor, [x, y]);

    return {
      extensions: distance > radius ? [[end, label]] : [],
      label,
      main: [
        shapes[first.shape].type === 'arc' ? anchor : move(anchor, [-x, -y]),
        end,
      ],
    };
  }

  const ends = getSizeEnds(shapes, size);
  const direction = getMeasuredDirection(size, ends);
  const main = ends.map((end) => {
    const position =
      (end[0] - label[0]) * direction[0] + (end[1] - label[1]) * direction[1];

    return move(label, [position * direction[0], position * direction[1]]);
  });

  return {
    extensions: [
      ...ends.map((end, index) => [end, main[index]]),
      [main[0], label],
    ],
    label,
    main,
  };
}

function getMeasuredDirection(
  { measure: type }: SketchSize,
  [start, end]: [Point2, Point2],
): Point2 {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);

  if (type === 'horizontal' || length === 0) {
    return [1, 0];
  }
  return type === 'vertical'
    ? [0, 1]
    : [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
}

function move([x, y]: Point2, [dx, dy]: Point2): Point2 {
  return [x + dx, y + dy];
}

function toRadians(angle: number): number {
  return (angle * Math.PI) / 180;
}
