import {
  type Point2,
  type SketchEntity,
  type SketchShape,
} from '../../../types/Feature';
import { getCommonPoints } from '../../../utils/pathCrossings';
import { getClosestPoint, getPathRatio, type Path } from '../../../utils/paths';
import { type ConstraintType } from '../../../utils/sketchConstraints';
import {
  getCurve,
  getDistance,
  getEnds,
  getEntityType,
  getMiddle,
  getPosition,
} from '../../../utils/sketchEntities';
import {
  findLinesAt,
  findLink,
  isPerpendicularTo,
} from '../../../utils/sketchLinks';
import { getDirection } from '../../../utils/sketchSizes';
import { snap, snapToGrid } from './sketchShapes';

const FLAT_MAX = 1e-3;

export type CatchOptions = {
  /** Center of the circle that goes through the point. */
  center?: Point2;
  gridStep: number;
  /** Start of the line that ends at the point. */
  start?: Point2;
  tolerance: number;
};

export type CaughtPoint = {
  point: Point2;
  /** Constraints that a click there adds. */
  types: ConstraintType[];
};

/**
 * Moves the pointer to the point or on the edge that is close to it. A line can
 * stay horizontal, vertical or at a right angle from where it starts, and a
 * circle only touches a line.
 */
export function catchPoint(
  shapes: SketchShape[],
  entity: SketchEntity | undefined,
  pointer: Point2,
  { center, gridStep, start, tolerance }: CatchOptions,
): CaughtPoint {
  if (entity?.kind === 'point') {
    return { point: getPosition(shapes, entity), types: ['coincident'] };
  }
  const perpendiculars = start
    ? findLinesAt(shapes, start)
        .map((line): Point2 => {
          const [x, y] = getDirection(shapes, line);
          return [-y, x];
        })
        // Already kept by the horizontal and the vertical
        .filter((direction) => !isFlat(direction))
    : [];
  const isClose = (point: Point2) => getDistance(point, pointer) < tolerance;
  const isLine = entity && getEntityType(shapes, entity) === 'line';

  if (center) {
    const point =
      entity && isLine && getClosestPoint(getEnds(shapes, entity), center);

    return point &&
      isPerpendicularTo(shapes, entity, subtract(point, center)) &&
      Math.abs(getDistance(center, point) - getDistance(center, pointer)) <
        tolerance
      ? { point, types: ['tangent'] }
      : { point: snap(pointer, [], gridStep, 0), types: [] };
  }
  let point: Point2 | undefined;

  if (entity) {
    const path = isLine ? getEnds(shapes, entity) : getCurve(shapes, entity);
    const crossings = start
      ? [[1, 0] as Point2, [0, 1] as Point2, ...perpendiculars].flatMap(
          (direction) => getCommonPoints([start, add(start, direction)], path),
        )
      : [];
    point =
      [
        ...(isLine ? [getMiddle(...getEnds(shapes, entity))] : []),
        ...crossings.filter((crossing) => isOnPath(path, crossing)),
      ]
        .filter(isClose)
        .sort((a, b) => getDistance(a, pointer) - getDistance(b, pointer))
        .at(0) ?? slide(path, pointer, gridStep);
  } else {
    point = perpendiculars
      .map((direction) => project(start!, direction, pointer, gridStep))
      .find(isClose);
  }
  point ??= snap(pointer, [], gridStep, tolerance, start);

  return { point, types: getTypes(shapes, point, start) };
}

function add([x, y]: Point2, [dx, dy]: Point2): Point2 {
  return [x + dx, y + dy];
}

function getTypes(
  shapes: SketchShape[],
  point: Point2,
  start: Point2 | undefined,
): ConstraintType[] {
  const link = findLink(shapes, point);
  const direction = start && subtract(point, start);
  const isPerpendicular =
    direction &&
    !isFlat(direction) &&
    findLinesAt(shapes, start).some((line) =>
      isPerpendicularTo(shapes, line, direction),
    );

  return [
    ...(link ? [link.type] : []),
    ...(isPerpendicular ? ['perpendicular' as const] : []),
  ];
}

/** Whether it is horizontal or vertical. */
function isFlat(direction: Point2): boolean {
  return direction.some((value) => Math.abs(value) < FLAT_MAX);
}

function isOnPath(path: Path, point: Point2): boolean {
  const ratio = getPathRatio(path, point);
  return ratio >= 0 && ratio <= 1;
}

/** Closest point of an endless line, at a round distance from its start. */
function project(
  start: Point2,
  [dx, dy]: Point2,
  pointer: Point2,
  gridStep: number,
): Point2 {
  const [x, y] = subtract(pointer, start);
  const length = Math.hypot(dx, dy);
  const distance = snapToGrid((x * dx + y * dy) / length, gridStep);

  return add(start, [(distance * dx) / length, (distance * dy) / length]);
}

/** Closest point of a path, still on the grid along a horizontal or vertical line. */
function slide(path: Path, pointer: Point2, gridStep: number): Point2 {
  const isFlatLine = Array.isArray(path) && isFlat(subtract(path[1], path[0]));

  return getClosestPoint(
    path,
    isFlatLine ? snap(pointer, [], gridStep, 0) : pointer,
  );
}

function subtract([x, y]: Point2, [otherX, otherY]: Point2): Point2 {
  return [x - otherX, y - otherY];
}
