import {
  type Point2,
  type SketchConstraint,
  type SketchEntity,
  type SketchShape,
} from '../types/Feature';
import { getArcHeight } from './arc';
import { getValues } from './sketchConstraints';
import {
  getDistance,
  getEnds,
  getEntities,
  getEntityType,
  getPoints,
  getPosition,
  getRadius,
  isSamePoint,
} from './sketchEntities';
import { doFilletsFit } from './sketchFillets';
import {
  getDirection,
  getOffsetFromLine,
  getTurn,
  isAngle,
  isFillet,
  measure,
} from './sketchSizes';

/** Values that are all zero when it is satisfied, in millimetres. */
export type Equation = {
  getErrors: (shapes: SketchShape[]) => number[];
  /** Indexes of the shapes it depends on. */
  shapes: number[];
};

/** Values of the row of a matrix that are not zero, with their columns. */
type SparseRow = [column: number, value: number][];

/** Sum of the squared errors below which there is nothing left to improve. */
const COST_MIN = 1e-18;
const DAMPING_MAX = 1e8;
const DAMPING_MIN = 1e-4;
const DERIVATIVE_STEP = 1e-4;
const ERROR_MAX = 1e-6;
/** Relative gain below which the iterations stop. */
const IMPROVEMENT_MIN = 1e-6;
const ITERATIONS_MAX = 100;
const LENGTH_MIN = 1e-3;
/** Importance of the constraints compared to the wishes. */
const PRIORITY = 100;
/** Derivatives below this one are noise. */
const RANK_TOLERANCE = 1e-5;

/**
 * Number of ways the sketch can still move, and whether an entity cannot. The
 * constraints have to be satisfied.
 */
export function analyseSketch(
  shapes: SketchShape[],
  constraints: SketchConstraint[],
): { freedom: number; isDefined: (entity: SketchEntity) => boolean } {
  const { count, jacobian, starts } = linearise(
    shapes,
    constraints.map((constraint) => createEquation(constraint, shapes)),
  );
  const { pivots, rows } = reduce(
    jacobian.map((sparseRow) => {
      const row = Array<number>(count).fill(0);
      sparseRow.forEach(([column, value]) => (row[column] = value));
      return row;
    }),
    count,
  );
  const isFree = (column: number) => !pivots.includes(column);
  // A parameter is held when it does not depend on any free one
  const heldParameters = new Set(
    pivots.filter((_, row) =>
      rows[row].every(
        (value, column) => !isFree(column) || Math.abs(value) < RANK_TOLERANCE,
      ),
    ),
  );
  return {
    freedom: count - pivots.length,
    isDefined: (entity) =>
      entity.shape < 0 ||
      shapes[entity.shape].source !== undefined ||
      (heldParameters.size > 0 &&
        getParameterIndexes(shapes[entity.shape], entity).every((index) =>
          heldParameters.has(starts[entity.shape] + index),
        )),
  };
}

/** What stays in place while an entity is dragged: the corner opposite to the one of a picture. */
export function createAnchorEquations(
  shapes: SketchShape[],
  { index, kind, shape }: SketchEntity,
): Equation[] {
  // Not the center, which moves everything
  if (shapes[shape].type !== 'picture' || kind !== 'point' || index > 3) {
    return [];
  }
  const anchor: SketchEntity = { index: (index + 2) % 4, kind, shape };
  const position = getPosition(shapes, anchor);

  return [
    {
      getErrors: (newShapes) =>
        subtract(getPosition(newShapes, anchor), position),
      shapes: [shape],
    },
  ];
}

/** Moves a dragged entity from a position of the pointer to another one. An arc is bent up to it. */
export function createDragEquation(
  shapes: SketchShape[],
  entity: SketchEntity,
  from: Point2,
  to: Point2,
): Equation {
  const shape = shapes[entity.shape];

  if (shape.type === 'arc' && entity.kind === 'edge') {
    const height = getArcHeight(shape.points, to) ?? shape.height;

    return {
      getErrors: (newShapes) =>
        subtract(toParameters(newShapes[entity.shape]), [
          ...shape.points.flat(),
          height,
        ]),
      shapes: [entity.shape],
    };
  }
  // What was clicked inside of a shape is the whole shape
  const read = (values: SketchShape[]) =>
    entity.kind === 'shape'
      ? getPoints(values[entity.shape]).flat()
      : getValues(values, entity);
  const values = read(shapes);
  let [dx, dy] = subtract(to, from);

  if (shape.type === 'rectangle' && entity.kind === 'edge') {
    // Its sides can only follow the pointer sideways
    const isHorizontal = entity.index % 2 === 0;
    dx = isHorizontal ? 0 : dx;
    dy = isHorizontal ? dy : 0;
  }
  let target = values.map(
    (value, index) => value + (index % 2 === 0 ? dx : dy),
  );

  if (entity.kind === 'point') {
    target = to;
  } else if (entity.kind === 'edge' && shape.type === 'circle') {
    const [x, y] = values;
    target = [x, y, getDistance([x, y], to)];
  }
  return {
    getErrors: (newShapes) => subtract(read(newShapes), target),
    shapes: [entity.shape],
  };
}

/** The start tells which solution is the closest one when there are several. */
export function createEquation(
  constraint: SketchConstraint,
  start: SketchShape[],
): Equation {
  return {
    getErrors: createErrorGetter(constraint, start),
    shapes: constraint.entities
      .map(({ shape }) => shape)
      .filter((shape) => shape >= 0),
  };
}

/** The new constraints, without the ones that the others already imply. */
export function getIndependentConstraints(
  shapes: SketchShape[],
  constraints: SketchConstraint[],
  newConstraints: SketchConstraint[],
): SketchConstraint[] {
  return newConstraints.reduce<SketchConstraint[]>(
    (kept, constraint) =>
      isIndependent(shapes, [...constraints, ...kept], constraint)
        ? [...kept, constraint]
        : kept,
    [],
  );
}

/** False when the other constraints already imply it. */
export function isIndependent(
  shapes: SketchShape[],
  constraints: SketchConstraint[],
  constraint: SketchConstraint,
): boolean {
  return (
    analyseSketch(shapes, [...constraints, constraint]).freedom <
    analyseSketch(shapes, constraints).freedom
  );
}

/**
 * Moves the shapes as little as possible so that they satisfy the constraints
 * and, if they can, the wishes: by default, that the sizes do not change.
 * Returns undefined when the constraints contradict each other.
 */
export function solveSketch(
  shapes: SketchShape[],
  constraints: (Equation | SketchConstraint)[],
  wishes: Equation[] = shapes.map((_, index) =>
    createSizeEquation(shapes, index),
  ),
): SketchShape[] | undefined {
  const equations = constraints.map((constraint) =>
    'type' in constraint ? createEquation(constraint, shapes) : constraint,
  );
  const approximation = minimise(shapes, [
    ...equations.map(({ getErrors, shapes: indexes }) => ({
      getErrors: (values: SketchShape[]) =>
        getErrors(values).map((error) => error * PRIORITY),
      shapes: indexes,
    })),
    ...wishes,
  ]);
  const solution = minimise(approximation, equations);
  const isSolved =
    solution.every(isValid) &&
    doFilletsFit({
      constraints: constraints.filter((constraint) => 'type' in constraint),
      shapes: solution,
    }) &&
    equations.every(({ getErrors }) =>
      getErrors(solution).every((error) => Math.abs(error) < ERROR_MAX),
    );
  return isSolved
    ? solution.map((shape) =>
        // Removes the floating-point noise, and the negative zeros
        fromParameters(
          shape,
          toParameters(shape).map((value) => Math.round(value * 1e6) / 1e6 + 0),
        ),
      )
    : undefined;
}

function createErrorGetter(
  constraint: SketchConstraint,
  start: SketchShape[],
): Equation['getErrors'] {
  const { entities, type } = constraint;
  const [first, second] = entities;
  const getType = (entity: SketchEntity) => getEntityType(start, entity);

  switch (type) {
    case 'coincident': {
      const secondType = getType(second);

      if (secondType === 'point') {
        return (shapes) =>
          subtract(getPosition(shapes, first), getPosition(shapes, second));
      }
      return secondType === 'line'
        ? (shapes) => [
            getOffsetFromLine(shapes, getPosition(shapes, first), second),
          ]
        : (shapes) => [
            getDistance(
              getPosition(shapes, first),
              getPosition(shapes, second),
            ) - getRadius(shapes, second),
          ];
    }
    case 'concentric':
    case 'midpoint':
      return (shapes) =>
        subtract(getPosition(shapes, first), getPosition(shapes, second));
    case 'equal':
      return (shapes) => [getSize(shapes, first) - getSize(shapes, second)];
    case 'fix':
      return (shapes) => subtract(getValues(shapes, first), constraint.at);
    case 'horizontal':
    case 'vertical': {
      const axis = type === 'horizontal' ? 1 : 0;

      return entities.length > 1
        ? (shapes) => [
            getPosition(shapes, first)[axis] -
              getPosition(shapes, second)[axis],
          ]
        : createTurnErrorGetter(
            (shapes) =>
              getTurn(
                type === 'horizontal' ? [1, 0] : [0, 1],
                getDirection(shapes, first),
              ),
            [0, 180],
            entities,
            start,
          );
    }
    case 'parallel':
    case 'perpendicular':
      return createTurnErrorGetter(
        (shapes) =>
          getTurn(getDirection(shapes, first), getDirection(shapes, second)),
        type === 'parallel' ? [0, 180] : [90, -90],
        entities,
        start,
      );
    case 'size': {
      if (isFillet(constraint)) {
        return () => [];
      }
      if (isAngle(constraint)) {
        return createTurnErrorGetter(
          (shapes) => measure(shapes, constraint),
          [constraint.value, -constraint.value],
          entities,
          start,
        );
      }
      const sign = measure(start, constraint) < 0 ? -1 : 1;
      return (shapes) => [
        sign * measure(shapes, constraint) - constraint.value,
      ];
    }
    case 'tangent': {
      const joint = findJoint(start, first, second);
      const isLine = getType(second) === 'line';

      if (joint) {
        return (shapes) => {
          const end = getPosition(shapes, joint);
          const center = getPosition(shapes, first);

          return isLine
            ? [
                getOffsetFromLine(shapes, end, second),
                getGapAlong(getDirection(shapes, second), end, center),
              ]
            : [
                getDistance(end, getPosition(shapes, second)) -
                  getRadius(shapes, second),
                getGapAlong(
                  [center[1] - end[1], end[0] - center[0]],
                  end,
                  getPosition(shapes, second),
                ),
              ];
        };
      }
      if (isLine) {
        const getOffset = (shapes: SketchShape[]) =>
          getOffsetFromLine(shapes, getPosition(shapes, first), second);
        const sign = getOffset(start) < 0 ? -1 : 1;

        return (shapes) => [
          sign * getOffset(shapes) - getRadius(shapes, first),
        ];
      }
      // One circle is inside the other when it holds its center
      const difference = getRadius(start, first) - getRadius(start, second);
      const isInside =
        getDistance(getPosition(start, first), getPosition(start, second)) <
        Math.max(getRadius(start, first), getRadius(start, second));
      const sign = difference < 0 ? -1 : 1;

      return (shapes) => [
        getDistance(getPosition(shapes, first), getPosition(shapes, second)) -
          (isInside
            ? sign * (getRadius(shapes, first) - getRadius(shapes, second))
            : getRadius(shapes, first) + getRadius(shapes, second)),
      ];
    }
  }
}

/** The points of a spline only move when something holds them. */
function createSizeEquation(start: SketchShape[], index: number): Equation {
  const edges = getEntities(start[index], index).filter(
    (entity) =>
      entity.kind === 'edge' && getEntityType(start, entity) !== 'spline',
  );
  const getSizes = (shapes: SketchShape[]) =>
    edges.map((edge) => getSize(shapes, edge));
  const sizes = getSizes(start);

  return {
    getErrors: (shapes) => subtract(getSizes(shapes), sizes),
    shapes: [index],
  };
}

/** Turns to the closest of the angles, in degrees. */
function createTurnErrorGetter(
  getAngle: (shapes: SketchShape[]) => number,
  targets: number[],
  lines: SketchEntity[],
  start: SketchShape[],
): Equation['getErrors'] {
  const getGap = (angle: number, target: number) =>
    ((((angle - target) % 360) + 540) % 360) - 180;
  const angle = getAngle(start);
  const [target] = targets.toSorted(
    (a, b) => Math.abs(getGap(angle, a)) - Math.abs(getGap(angle, b)),
  );
  // Length of the arc, so that the errors are all lengths
  const scale =
    ((Math.PI / 180) *
      lines.reduce((sum, line) => sum + getSize(start, line), 0)) /
    lines.length;

  return (shapes) => [scale * getGap(getAngle(shapes), target)];
}

/**
 * End that an arc shares with a line or another arc. Their directions are
 * compared there, as the distance between them hardly changes when they turn
 * around it: it is the largest one when they are tangent.
 */
function findJoint(
  shapes: SketchShape[],
  arc: SketchEntity,
  other: SketchEntity,
): SketchEntity | undefined {
  const getArcEnds = (entity: SketchEntity): SketchEntity[] =>
    shapes[entity.shape].type === 'arc'
      ? [0, 1].map((index) => ({ index, kind: 'point', shape: entity.shape }))
      : [];
  const otherEnds =
    getEntityType(shapes, other) === 'line'
      ? getEnds(shapes, other)
      : getArcEnds(other).map((end) => getPosition(shapes, end));

  return getArcEnds(arc).find((end) =>
    otherEnds.some((point) => isSamePoint(point, getPosition(shapes, end))),
  );
}

function fromParameters(shape: SketchShape, parameters: number[]): SketchShape {
  if (shape.source) {
    return shape;
  }
  switch (shape.type) {
    case 'arc': {
      const [startX, startY, endX, endY, height] = parameters;
      return {
        ...shape,
        height,
        points: [
          [startX, startY],
          [endX, endY],
        ],
      };
    }
    case 'circle': {
      const [x, y, radius] = parameters;
      return { ...shape, diameter: 2 * radius, x, y };
    }
    case 'line':
    case 'picture':
    case 'polyline':
    case 'spline':
      return {
        ...shape,
        points: shape.points.map((_, index): Point2 => [
          parameters[2 * index],
          parameters[2 * index + 1],
        ]),
      };
    case 'rectangle': {
      const [left, bottom, right, top] = parameters;
      return {
        ...shape,
        height: top - bottom,
        width: right - left,
        x: (left + right) / 2,
        y: (bottom + top) / 2,
      };
    }
  }
}

/** Distance from a point to another one in a direction. */
function getGapAlong([x, y]: Point2, from: Point2, to: Point2): number {
  return (
    (x * (to[0] - from[0]) + y * (to[1] - from[1])) / (Math.hypot(x, y) || 1)
  );
}

/** Parameters of a shape that move one of its entities. */
function getParameterIndexes(
  shape: SketchShape,
  entity: SketchEntity,
): number[] {
  const parameters = toParameters(shape);
  const read = (values: number[]) =>
    getValues([fromParameters(shape, values)], { ...entity, shape: 0 });
  const current = read(parameters);

  return parameters.flatMap((value, index) =>
    read(parameters.with(index, value + 1)).some(
      (moved, position) => Math.abs(moved - current[position]) > 0.1,
    )
      ? [index]
      : [],
  );
}

function getSize(shapes: SketchShape[], entity: SketchEntity): number {
  return getEntityType(shapes, entity) === 'circle'
    ? getRadius(shapes, entity)
    : getDistance(...getEnds(shapes, entity));
}

/** An inverted shape would exchange its points. */
function isValid(shape: SketchShape): boolean {
  switch (shape.type) {
    case 'arc':
      return (
        Math.abs(shape.height) > LENGTH_MIN &&
        getDistance(shape.points[0], shape.points[1]) > LENGTH_MIN
      );
    case 'circle':
      return shape.diameter > LENGTH_MIN;
    case 'line':
    case 'picture':
      return getDistance(shape.points[0], shape.points[1]) > LENGTH_MIN;
    case 'polyline':
      return true;
    case 'rectangle':
      return shape.height > LENGTH_MIN && shape.width > LENGTH_MIN;
    case 'spline':
      return shape.points.every(
        (point, index) =>
          (index === 0 && !shape.isClosed) ||
          getDistance(point, shape.points.at(index - 1)!) > LENGTH_MIN,
      );
  }
}

/** Errors of the equations and their derivatives by parameter, one row per error. */
function linearise(
  shapes: SketchShape[],
  equations: Equation[],
): {
  /** Number of parameters. */
  count: number;
  errors: number[];
  jacobian: SparseRow[];
  /** Index of the first parameter of each shape. */
  starts: number[];
} {
  let count = 0;
  const starts: number[] = [];
  // Each shape with one of its parameters a little smaller, then a little larger
  const moves = shapes.map((shape) => {
    const parameters = toParameters(shape);
    starts.push(count);
    count += parameters.length;

    return parameters.map((value, index) =>
      [-DERIVATIVE_STEP, DERIVATIVE_STEP].map((step) =>
        fromParameters(shape, parameters.with(index, value + step)),
      ),
    );
  });
  const movedShapes = [...shapes];
  const errors: number[] = [];
  const jacobian: SparseRow[] = [];

  for (const equation of equations) {
    const rows = equation.getErrors(shapes).map((error): SparseRow => {
      errors.push(error);
      return [];
    });
    jacobian.push(...rows);

    for (const shape of new Set(equation.shapes)) {
      moves[shape].forEach((move, index) => {
        const [before, after] = move.map((movedShape) => {
          movedShapes[shape] = movedShape;
          return equation.getErrors(movedShapes);
        });
        rows.forEach((row, position) => {
          const value =
            (after[position] - before[position]) / (2 * DERIVATIVE_STEP);

          if (value !== 0) {
            row.push([starts[shape] + index, value]);
          }
        });
      });
      movedShapes[shape] = shapes[shape];
    }
  }
  return { count, errors, jacobian, starts };
}

/** Levenberg-Marquardt: the damping also picks the smallest move among the possible ones. */
function minimise(shapes: SketchShape[], equations: Equation[]): SketchShape[] {
  const getCost = (values: SketchShape[]) =>
    equations.reduce(
      (cost, { getErrors }) =>
        cost + getErrors(values).reduce((sum, error) => sum + error ** 2, 0),
      0,
    );
  let current = shapes;
  let cost = getCost(current);
  let damping = DAMPING_MIN;

  for (
    let iteration = 0;
    iteration < ITERATIONS_MAX && cost > COST_MIN;
    iteration++
  ) {
    const { count, errors, jacobian, starts } = linearise(current, equations);
    const parameters = current.map(toParameters);
    const matrix = Array.from({ length: count }, () => new Float64Array(count));
    const vector = new Float64Array(count);

    jacobian.forEach((line, index) => {
      for (const [row, value] of line) {
        vector[row] -= value * errors[index];

        for (const [column, other] of line) {
          matrix[row][column] += value * other;
        }
      }
    });
    const previousCost = cost;

    while (cost === previousCost && damping < DAMPING_MAX) {
      const moves = solveDamped(matrix, vector, damping);
      const candidate = current.map((shape, index) =>
        fromParameters(
          shape,
          parameters[index].map(
            (value, position) => value + moves[starts[index] + position],
          ),
        ),
      );
      const candidateCost = getCost(candidate);

      if (candidateCost < cost) {
        current = candidate;
        cost = candidateCost;
        damping = Math.max(damping / 10, DAMPING_MIN);
      } else {
        damping *= 10;
      }
    }
    if (previousCost - cost < IMPROVEMENT_MIN * previousCost) {
      break;
    }
  }
  return current;
}

/** Gauss-Jordan elimination. The pivot of each row is the only value of its column. */
function reduce(
  matrix: number[][],
  columnCount: number,
): { pivots: number[]; rows: number[][] } {
  const rows = matrix.map((row) => [...row]);
  const pivots: number[] = [];

  for (let column = 0; column < columnCount; column++) {
    const position = pivots.length;
    let best = position;

    for (let index = position; index < rows.length; index++) {
      if (Math.abs(rows[index][column]) > Math.abs(rows[best][column])) {
        best = index;
      }
    }
    if (position >= rows.length) {
      break;
    }
    const pivot = rows[best][column];

    if (Math.abs(pivot) < RANK_TOLERANCE) {
      continue;
    }
    // In this order, as they may be the same row
    [rows[best], rows[position]] = [
      rows[position],
      rows[best].map((value) => value / pivot),
    ];
    rows.forEach((row, index) => {
      const factor = row[column];

      if (index !== position && factor !== 0) {
        rows[position].forEach((value, item) => {
          row[item] -= factor * value;
        });
      }
    });
    pivots.push(column);
  }
  return { pivots, rows };
}

/**
 * Solves the system of a symmetric matrix whose diagonal is increased, which
 * makes it positive definite: it is split into L D Lt. Most of the shapes are
 * not linked to each other, so most of the values are zeros, that are skipped.
 */
function solveDamped(
  matrix: Float64Array[],
  vector: Float64Array,
  damping: number,
): Float64Array {
  const rows = matrix.map((row) => row.slice());
  const solution = vector.slice();
  /** Rows below each pivot that depend on it. */
  const links: number[][] = [];

  rows.forEach((row, pivot) => {
    row[pivot] += damping;
    const linked: number[] = [];

    for (let index = pivot + 1; index < rows.length; index++) {
      if (rows[index][pivot] !== 0) {
        linked.push(index);
      }
    }
    links.push(linked);

    linked.forEach((index, position) => {
      const factor = rows[index][pivot] / row[pivot];

      // Only the lower half is used
      for (let other = 0; other <= position; other++) {
        rows[index][linked[other]] -= factor * rows[linked[other]][pivot];
      }
      solution[index] -= factor * solution[pivot];
    });
  });
  for (let pivot = rows.length - 1; pivot >= 0; pivot--) {
    for (const index of links[pivot]) {
      solution[pivot] -= rows[index][pivot] * solution[index];
    }
    solution[pivot] /= rows[pivot][pivot];
  }
  return solution;
}

function subtract(a: number[], b: number[]): number[] {
  return a.map((value, index) => value - b[index]);
}

/** What follows a body does not move. */
function toParameters(shape: SketchShape): number[] {
  if (shape.source) {
    return [];
  }
  switch (shape.type) {
    case 'arc':
      return [...shape.points.flat(), shape.height];
    case 'circle':
      return [shape.x, shape.y, shape.diameter / 2];
    case 'line':
    case 'picture':
    case 'polyline':
    case 'spline':
      return shape.points.flat();
    case 'rectangle':
      return [
        shape.x - shape.width / 2,
        shape.y - shape.height / 2,
        shape.x + shape.width / 2,
        shape.y + shape.height / 2,
      ];
  }
}
