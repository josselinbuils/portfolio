import { type Vector3 } from 'three';

import { getAxis, getDistance, getProfilePoint, type Surface } from './surface';

type Parameter = Exclude<keyof Surface, 'kind'>;

const AXIS_PARAMETERS: Parameter[] = ['axisX', 'axisY', 'axisZ'];
const MAX_STEPS = 10;
const ORIGIN_PARAMETERS: Parameter[] = ['x', 'y', 'z'];
const LINE_PARAMETERS = [...AXIS_PARAMETERS, ...ORIGIN_PARAMETERS];
const PARAMETERS: Record<Surface['kind'], Parameter[]> = {
  cone: [...LINE_PARAMETERS, 'radius', 'angle'],
  cylinder: [...LINE_PARAMETERS, 'radius'],
  plane: LINE_PARAMETERS,
  sphere: [...ORIGIN_PARAMETERS, 'tube'],
  torus: [...LINE_PARAMETERS, 'radius', 'tube'],
};

/** Straightens, aligns and rounds a surface, within the error of its fit. */
export function cleanSurface(
  surface: Surface,
  points: Vector3[],
  tolerance: number,
): Surface {
  const getError = (candidate: Surface) =>
    points.reduce(
      (error, point) =>
        Math.max(error, Math.abs(getDistance(candidate, point))),
      0,
    );
  const maxError = 1.5 * getError(surface) + tolerance;
  const axis = getAxis(surface).round();
  let result = surface;

  function accept(candidate: Surface): boolean {
    const isAccurate = getError(candidate) < maxError;

    if (isAccurate) {
      result = candidate;
    }
    return isAccurate;
  }

  if (surface.kind === 'cone') {
    accept(fitSurface({ ...surface, angle: 0, kind: 'cylinder' }, points));
  }
  const sizes = PARAMETERS[result.kind].filter(
    (name) => !LINE_PARAMETERS.includes(name),
  );
  const isAligned =
    axis.length() === 1 &&
    accept(
      fitSurface(
        { ...result, axisX: axis.x, axisY: axis.y, axisZ: axis.z },
        points,
        [...ORIGIN_PARAMETERS, ...sizes],
      ),
    );

  if (sizes.length > 0) {
    accept(
      fitSurface(
        roundParameters(result, sizes, tolerance),
        points,
        ORIGIN_PARAMETERS,
      ),
    );
  }
  if (isAligned) {
    accept(roundParameters(result, ORIGIN_PARAMETERS, tolerance));
  }
  return result;
}

/** Circle or sphere that goes the closest to the points, by least squares. */
export function fitBall(points: number[][]): {
  center: number[];
  radius: number;
} {
  const [start] = points;
  const offsets = points.map((point) =>
    point.map((value, axis) => value - start[axis]),
  );
  // |p - c|² = r² is linear in c and r² - |c|²
  const solution = solveLeastSquares(
    offsets.map((offset) => [...offset.map((value) => 2 * value), 1]),
    offsets.map((offset) => dot(offset, offset)),
  );
  const center = solution.slice(0, -1);

  return {
    center: center.map((value, axis) => value + start[axis]),
    radius: Math.sqrt(solution.at(-1)! + dot(center, center)),
  };
}

/** Levenberg-Marquardt: brings the distances from the points to 0. */
export function fitSurface(
  surface: Surface,
  points: Vector3[],
  parameters = PARAMETERS[surface.kind],
): Surface {
  let damping = 1e-4;
  let best = surface;
  let distances = points.map((point) => getDistance(best, point));

  for (
    let step = 0;
    step < MAX_STEPS && dot(distances, distances) > 1e-18 * points.length;
    step++
  ) {
    const pointSlopes = points.map((point) => getSlopes(best, point));
    const slopes = parameters.map((parameter) =>
      pointSlopes.map((pointSlope) => pointSlope[parameter]),
    );
    // Moving the origin along the axis changes nothing, hence the constant term
    const changes = solve(
      slopes.map((row, rowIndex) =>
        slopes.map((column, columnIndex) =>
          rowIndex === columnIndex
            ? dot(row, column) * (1 + damping) + 1e-9
            : dot(row, column),
        ),
      ),
      slopes.map((row) => -dot(row, distances)),
    );
    const candidate = { ...best };
    parameters.forEach((parameter, index) => {
      candidate[parameter] += changes[index];
    });
    const newDistances = points.map((point) => getDistance(candidate, point));
    const gain =
      1 - dot(newDistances, newDistances) / dot(distances, distances);

    if (gain > 0) {
      best = candidate;
      distances = newDistances;
      damping = Math.max(damping / 10, 1e-8);

      if (gain < 1e-2) {
        break;
      }
    } else {
      damping *= 10;
    }
  }
  return best;
}

/** Gaussian elimination. */
export function solve(matrix: number[][], values: number[]): number[] {
  const rows = matrix.map((row, index) => [...row, values[index]]);
  const size = rows.length;

  for (let column = 0; column < size; column++) {
    let pivot = column;

    for (let row = column + 1; row < size; row++) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) {
        pivot = row;
      }
    }
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];

    for (let row = 0; row < size; row++) {
      if (row !== column) {
        const factor = rows[row][column] / rows[column][column];

        for (let index = column; index <= size; index++) {
          rows[row][index] -= factor * rows[column][index];
        }
      }
    }
  }
  return rows.map((row, index) => row[size] / row[index]);
}

export function solveLeastSquares(
  rows: number[][],
  values: number[],
): number[] {
  const columns = rows[0].map((_, index) => rows.map((row) => row[index]));

  return solve(
    columns.map((a) => columns.map((b) => dot(a, b))),
    columns.map((column) => dot(column, values)),
  );
}

function dot(a: number[], b: number[]): number {
  let sum = 0;

  for (let index = 0; index < a.length; index++) {
    sum += a[index] * b[index];
  }
  return sum;
}

/** Derivatives of the distance from a point to a surface. */
function getSlopes(
  surface: Surface,
  point: Vector3,
): Record<Parameter, number> {
  const { angle, axisX, axisY, axisZ, kind, radius } = surface;
  const [r, z] = getProfilePoint(surface, point);
  const length = Math.hypot(axisX, axisY, axisZ);
  const getRadial = (offset: number, axis: number) =>
    r > 0 ? (offset - (z * axis) / length) / r : 0;
  const radialX = getRadial(point.x - surface.x, axisX);
  const radialY = getRadial(point.y - surface.y, axisY);
  const radialZ = getRadial(point.z - surface.z, axisZ);
  // Normal of the profile: away from the axis, then along it
  let normalR = Math.cos(angle);
  let normalZ = -Math.sin(angle);

  if (kind === 'plane') {
    normalR = 0;
    normalZ = 1;
  } else if (kind === 'sphere' || kind === 'torus') {
    const distance = Math.hypot(r - radius, z) || 1;
    normalR = (r - radius) / distance;
    normalZ = z / distance;
  }
  const turn = (normalZ * r - normalR * z) / length;

  return {
    angle: (radius - r) * Math.sin(angle) - z * Math.cos(angle),
    axisX: turn * radialX,
    axisY: turn * radialY,
    axisZ: turn * radialZ,
    radius: -normalR,
    tube: -1,
    x: -normalR * radialX - (normalZ * axisX) / length,
    y: -normalR * radialY - (normalZ * axisY) / length,
    z: -normalR * radialZ - (normalZ * axisZ) / length,
  };
}

/** Shortest decimal number close to a value. */
function round(value: number, tolerance: number): number {
  for (let digits = 0; digits < 7; digits++) {
    const rounded = Number(value.toFixed(digits));

    if (Math.abs(rounded - value) < tolerance) {
      return rounded;
    }
  }
  return value;
}

function roundParameters(
  surface: Surface,
  names: Parameter[],
  tolerance: number,
): Surface {
  const rounded = { ...surface };

  names.forEach((name) => {
    const unit = name === 'angle' ? Math.PI / 180 : 1;
    rounded[name] = round(surface[name] / unit, tolerance) * unit;
  });
  return rounded;
}
