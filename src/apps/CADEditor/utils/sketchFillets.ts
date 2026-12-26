import {
  type Point2,
  type SketchContent,
  type SketchEntity,
  type SketchShape,
  type SketchSize,
} from '../types/Feature';
import {
  getDistance,
  getDistanceTo,
  getEnds,
  getEntities,
  getEntityType,
  getOutline,
  isSameEntity,
  isSamePoint,
  ORIGIN,
} from './sketchEntities';
import { getTurn, isFillet } from './sketchSizes';

const LENGTH_MIN = 1e-6;

/** Arc that replaces a corner. */
export type Fillet = {
  corner: Point2;
  /** End of the arc on each line. */
  ends: [Point2, Point2];
  /** The one of the arc, from its first end to its second one. */
  height: number;
  lines: [SketchEntity, SketchEntity];
  size: SketchSize;
};

/** What can be picked in a sketch. */
export type SketchPart = Fillet | SketchEntity;

/** Line that starts from a corner. */
type Arm = { corner: Point2; end: Point2; line: SketchEntity };

/** Whether the lines are long enough for their fillets. */
export function doFilletsFit(sketch: SketchContent): boolean {
  return getCuts(sketch).every(({ ratio }) => ratio === 1);
}

/** The closest point, otherwise the closest edge or fillet, as they are drawn. */
export function findPartAt(
  shapes: SketchShape[],
  fillets: Fillet[],
  point: Point2,
  tolerance: number,
  canPick: (part: SketchPart) => boolean,
): SketchPart | undefined {
  const edges = shapes
    .flatMap(getEntities)
    .filter(({ kind }) => kind === 'edge');

  return [getVisiblePoints(shapes, fillets), [...edges, ...fillets]]
    .map(
      (parts) =>
        parts
          .filter(canPick)
          .map((part) => ({
            distance: getDistanceToPart(shapes, fillets, part, point),
            part,
          }))
          .filter(({ distance }) => distance < tolerance)
          .sort((a, b) => a.distance - b.distance)
          .at(0)?.part,
    )
    .find((part) => part !== undefined);
}

/** Lines that a corner links, unless they no longer meet. */
export function getArms(
  shapes: SketchShape[],
  corner: SketchEntity[],
): [Arm, Arm] | undefined {
  const [first, second = first] = corner;
  const outline = getOutline(shapes[first.shape]);
  const other = getOutline(shapes[second.shape]);

  if (!isSamePoint(outline[first.index], other[second.index])) {
    return;
  }
  const createArm = (
    { index, shape }: SketchEntity,
    points: Point2[],
    step: number,
  ): Arm => {
    const count = points.length;
    // The edge is numbered like the first one of its two points
    const isLine = shapes[shape].type === 'line';
    const next = (index + step + count) % count;

    return {
      corner: points[index],
      end: points[next],
      line: {
        index: isLine ? 0 : step > 0 ? index : next,
        kind: 'edge',
        shape,
      },
    };
  };
  return [createArm(first, outline, 1), createArm(second, other, -1)];
}

/** They are smaller than their sizes when the lines are too short. */
export function getFillets(sketch: SketchContent): Fillet[] {
  return getCuts(sketch).flatMap(({ arms, length, ratio, size, turn }) => {
    const ends = arms.map(({ corner, end }): Point2 => {
      const position = (ratio * length) / getDistance(corner, end);

      return [
        corner[0] + position * (end[0] - corner[0]),
        corner[1] + position * (end[1] - corner[1]),
      ];
    }) as [Point2, Point2];
    const height =
      ratio * size.value * (1 - Math.sin(Math.abs(turn) / 2)) * Math.sign(turn);

    return Math.abs(height) > LENGTH_MIN
      ? [
          {
            corner: arms[0].corner,
            ends,
            height,
            lines: [arms[0].line, arms[1].line],
            size,
          },
        ]
      : [];
  });
}

/** Ends of a line or of a part of it, without what the fillets replace. */
export function getShortenedEnds(
  ends: Point2[],
  line: SketchEntity,
  fillets: Fillet[],
): Point2[] {
  return ends.map(
    (point) =>
      fillets
        .filter(({ corner }) => isSamePoint(corner, point))
        .flatMap((fillet) =>
          fillet.ends.filter((_, index) =>
            isSameEntity(fillet.lines[index], line),
          ),
        )
        .at(0) ?? point,
  );
}

/**
 * Points of the sketch and its origin, without the corners that are rounded, nor
 * the points that an edge of a body does not have.
 */
export function getVisiblePoints(
  shapes: SketchShape[],
  fillets: Fillet[],
): SketchEntity[] {
  return [ORIGIN, ...shapes.flatMap(getEntities)].filter(
    (entity) =>
      entity.kind === 'point' &&
      !isRounded(fillets, entity) &&
      !isBetweenEnds(shapes, entity),
  );
}

/** A whole shape contains its edges, its points and its fillets. */
export function isPartOf(part: SketchPart, other: SketchPart): boolean {
  if ('size' in other) {
    return 'size' in part && part.size === other.size;
  }
  return 'size' in part
    ? other.kind === 'shape' &&
        part.lines.some(({ shape }) => shape === other.shape)
    : isSameEntity(part, other) ||
        (other.kind === 'shape' && other.shape === part.shape);
}

export function isRounded(fillets: Fillet[], point: SketchEntity): boolean {
  return fillets.some(({ size }) =>
    size.entities.some((corner) => isSameEntity(corner, point)),
  );
}

/** What each fillet takes from its two lines. */
function getCuts({ constraints = [], shapes }: SketchContent) {
  const cuts = constraints.filter(isFillet).flatMap((size) => {
    const arms = getArms(shapes, size.entities);

    if (!arms) {
      return [];
    }
    const [direction, otherDirection] = arms.map(({ corner, end }): Point2 => [
      end[0] - corner[0],
      end[1] - corner[1],
    ]);
    const turn = (getTurn(direction, otherDirection) * Math.PI) / 180;

    return [
      { arms, length: size.value / Math.tan(Math.abs(turn) / 2), size, turn },
    ];
  });
  /** Part of what the fillets need that a line can give. */
  const getRatio = ({ corner, end, line }: Arm) => {
    const needed = cuts
      .filter(({ arms }) => arms.some((arm) => isSameEntity(arm.line, line)))
      .reduce((sum, { length }) => sum + length, 0);
    const available = getDistance(corner, end);

    return needed > available + LENGTH_MIN ? available / needed : 1;
  };

  return cuts.map((cut) => ({
    ...cut,
    ratio: Math.min(...cut.arms.map(getRatio)),
  }));
}

function getDistanceToPart(
  shapes: SketchShape[],
  fillets: Fillet[],
  part: SketchPart,
  point: Point2,
): number {
  const getDistanceToShape = (shape: SketchShape) =>
    getDistanceTo([shape], { index: 0, kind: 'edge', shape: 0 }, point);

  if ('size' in part) {
    return getDistanceToShape({
      height: part.height,
      points: part.ends,
      type: 'arc',
    });
  }
  return getEntityType(shapes, part) === 'line'
    ? getDistanceToShape({
        points: getShortenedEnds(getEnds(shapes, part), part, fillets),
        type: 'line',
      })
    : getDistanceTo(shapes, part, point);
}

/** Whether it is one of the points that make a spline follow the edge of a body. */
function isBetweenEnds(
  shapes: SketchShape[],
  { index, shape: shapeIndex }: SketchEntity,
): boolean {
  const shape = shapes.at(shapeIndex);

  return (
    shapeIndex >= 0 &&
    shape?.type === 'spline' &&
    shape.source !== undefined &&
    index > 0 &&
    (shape.isClosed === true || index < shape.points.length - 1)
  );
}
