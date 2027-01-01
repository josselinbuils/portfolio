import { Euler, Matrix4, Vector3 } from 'three';

/** The distance to a surface, negative inside it, in metres. */
export type Field = (x: number, y: number, z: number) => number;

export type Point = [number, number, number];

/** An ellipse of a loft, with its half sizes: to the sides, to the front and to the back. */
export type Section = { at: Point; back?: number; front: number; side: number };

const SPAN_STEPS = 6;

/** Adds folds and dents to what is close to the surface. */
export function crease(
  field: Field,
  creases: Field[],
  noise: { depth: number; scale: number },
): Field {
  return (x, y, z) => {
    let distance = field(x, y, z);

    if (Math.abs(distance) < 0.03) {
      distance +=
        noise.depth *
        getNoise(x * noise.scale, y * noise.scale, z * noise.scale);

      for (const getDepth of creases) {
        distance += getDepth(x, y, z);
      }
    }
    return distance;
  };
}

/** The space between two planes that follow each other along an axis. */
export function createBand(
  at: Vector3,
  axis: Vector3,
  start: number,
  end: number,
): Field {
  const { x: axisX, y: axisY, z: axisZ } = axis.clone().normalize();
  const middle = (start + end) / 2;

  return (x, y, z) =>
    Math.abs(
      (x - at.x) * axisX + (y - at.y) * axisY + (z - at.z) * axisZ - middle,
    ) -
    (end - start) / 2;
}

/** With round edges. */
export function createBox(at: Point, halfSize: Point, radius: number): Field {
  return (x, y, z) => {
    const outX = Math.abs(x - at[0]) - halfSize[0] + radius;
    const outY = Math.abs(y - at[1]) - halfSize[1] + radius;
    const outZ = Math.abs(z - at[2]) - halfSize[2] + radius;

    return (
      Math.hypot(Math.max(outX, 0), Math.max(outY, 0), Math.max(outZ, 0)) +
      Math.min(Math.max(outX, outY, outZ), 0) -
      radius
    );
  };
}

/** Waves of a cloth around a point, that follow each other along an axis. On both sides when it is on the left. */
export function createCreases(
  at: Point,
  axis: Point,
  { depth, range, spacing }: { depth: number; range: number; spacing: number },
): Field {
  const [axisX, axisY, axisZ] = new Vector3(...axis).normalize();

  return (x, y, z) => {
    const offsetX = (at[0] > 0 ? Math.abs(x) : x) - at[0];
    const offsetY = y - at[1];
    const offsetZ = z - at[2];
    const reach =
      1 - (offsetX ** 2 + offsetY ** 2 + offsetZ ** 2) / (range * range);

    if (reach <= 0) {
      return 0;
    }
    const along = offsetX * axisX + offsetY * axisY + offsetZ * axisZ;
    const wobble = 1.1 * getNoise(x * 11, y * 11, z * 11);
    const wave = Math.sin(Math.PI * (along / spacing + wobble));

    // Narrow valleys between wide folds
    return (
      depth * reach * reach * (1.02 - Math.sqrt(wave * wave + 0.02)) ** 1.5
    );
  };
}

export function createEllipsoid(at: Point, radii: Point): Field {
  const [radiusX, radiusY, radiusZ] = radii;

  return (x, y, z) =>
    getEllipsoidDistance(
      x - at[0],
      y - at[1],
      z - at[2],
      radiusX,
      radiusY,
      radiusZ,
    );
}

/** A smooth shape that goes through sections, from the lowest one to the highest one. */
export function createLoft(sections: Section[]): Field {
  const nodes = interpolate(sections);
  const center = new Vector3();
  nodes.forEach(({ at }) => center.addScaledVector(at, 1 / nodes.length));
  const range = Math.max(
    ...nodes.map(
      ({ at, back, front, side }) =>
        at.distanceTo(center) + Math.max(back, front, side),
    ),
  );

  return (x, y, z) => {
    const farDistance =
      Math.hypot(x - center.x, y - center.y, z - center.z) - range;

    if (farDistance > 0.08) {
      return farDistance;
    }
    let closest = Infinity;
    let closestNode = 0;
    let closestRatio = 0;

    for (let index = 0; index < nodes.length - 1; index++) {
      const { at, length, step } = nodes[index];
      const offsetX = x - at.x;
      const offsetY = y - at.y;
      const offsetZ = z - at.z;
      const ratio = Math.min(
        Math.max(
          (offsetX * step.x + offsetY * step.y + offsetZ * step.z) /
            length ** 2,
          0,
        ),
        1,
      );
      const distance =
        (offsetX - ratio * step.x) ** 2 +
        (offsetY - ratio * step.y) ** 2 +
        (offsetZ - ratio * step.z) ** 2;

      if (distance < closest) {
        closest = distance;
        closestNode = index;
        closestRatio = ratio;
      }
    }
    const start = nodes[closestNode];
    const end = nodes[closestNode + 1];
    const mix = (from: number, to: number) => from + (to - from) * closestRatio;
    const offsetX = x - mix(start.at.x, end.at.x);
    const offsetY = y - mix(start.at.y, end.at.y);
    const offsetZ = z - mix(start.at.z, end.at.z);
    const sidePart =
      offsetX * mix(start.sideAxis.x, end.sideAxis.x) +
      offsetY * mix(start.sideAxis.y, end.sideAxis.y) +
      offsetZ * mix(start.sideAxis.z, end.sideAxis.z);
    const frontPart =
      offsetX * mix(start.frontAxis.x, end.frontAxis.x) +
      offsetY * mix(start.frontAxis.y, end.frontAxis.y) +
      offsetZ * mix(start.frontAxis.z, end.frontAxis.z);
    const endPart = Math.sqrt(
      Math.max(closest - sidePart ** 2 - frontPart ** 2, 0),
    );
    const side = mix(start.side, end.side);
    const depth =
      frontPart > 0 ? mix(start.front, end.front) : mix(start.back, end.back);

    return getEllipsoidDistance(
      sidePart,
      frontPart,
      endPart,
      side,
      depth,
      Math.min(side, depth),
    );
  };
}

/** Smooth, between -1 and 1. */
export function getNoise(x: number, y: number, z: number): number {
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  const cellZ = Math.floor(z);
  const ratioX = smooth(x - cellX);
  const ratioY = smooth(y - cellY);
  const ratioZ = smooth(z - cellZ);
  let sum = 0;

  for (let corner = 0; corner < 8; corner++) {
    const stepX = corner & 1;
    const stepY = (corner >> 1) & 1;
    const stepZ = corner >> 2;

    sum +=
      getHash(cellX + stepX, cellY + stepY, cellZ + stepZ) *
      (stepX ? ratioX : 1 - ratioX) *
      (stepY ? ratioY : 1 - ratioY) *
      (stepZ ? ratioZ : 1 - ratioZ);
  }
  return 2 * sum - 1;
}

/** What is in both, with a round edge. */
export function intersect(a: number, b: number, roundness = 0.0001): number {
  return -unite(-a, -b, roundness);
}

/** The same one on both sides. */
export function mirror(field: Field): Field {
  return (x, y, z) => field(Math.abs(x), y, z);
}

/** Turns a field around its origin, then moves it. */
export function place(field: Field, at: Point, angles: Point): Field {
  const { elements } = new Matrix4()
    .makeRotationFromEuler(new Euler(...angles))
    .setPosition(...at)
    .invert();

  return (x, y, z) =>
    field(
      elements[0] * x + elements[4] * y + elements[8] * z + elements[12],
      elements[1] * x + elements[5] * y + elements[9] * z + elements[13],
      elements[2] * x + elements[6] * y + elements[10] * z + elements[14],
    );
}

/** Two distances as one, with a smooth joint. */
export function unite(a: number, b: number, roundness: number): number {
  const blend = Math.max(roundness - Math.abs(a - b), 0) / roundness;
  return Math.min(a, b) - (blend * blend * roundness) / 4;
}

function getEllipsoidDistance(
  x: number,
  y: number,
  z: number,
  radiusX: number,
  radiusY: number,
  radiusZ: number,
): number {
  const size = Math.hypot(x / radiusX, y / radiusY, z / radiusZ);
  const slope = Math.hypot(
    x / radiusX ** 2,
    y / radiusY ** 2,
    z / radiusZ ** 2,
  );
  return slope < 1e-6
    ? -Math.min(radiusX, radiusY, radiusZ)
    : (size * (size - 1)) / slope;
}

function getHash(x: number, y: number, z: number): number {
  let hash =
    Math.imul(x, 374_761_393) ^
    Math.imul(y, 668_265_263) ^
    Math.imul(z, 1_274_126_177);
  hash = Math.imul(hash ^ (hash >>> 13), 1_103_515_245);

  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}

/** Many sections between the given ones, with what it takes to measure distances to them. */
function interpolate(sections: Section[]) {
  const values = sections.map(({ at, back, front, side }) => [
    ...at,
    side,
    front,
    back ?? front,
  ]);
  const count = (sections.length - 1) * SPAN_STEPS;
  const points = Array.from({ length: count + 1 }, (_, index) => {
    const span = Math.min(Math.floor(index / SPAN_STEPS), sections.length - 2);
    const ratio = index / SPAN_STEPS - span;
    const [before, start, end, after] = [-1, 0, 1, 2].map(
      (shift) =>
        values[Math.min(Math.max(span + shift, 0), sections.length - 1)],
    );
    return start.map(
      (value, axis) =>
        value +
        (ratio *
          (end[axis] -
            before[axis] +
            ratio *
              (2 * before[axis] -
                5 * value +
                4 * end[axis] -
                after[axis] +
                ratio *
                  (3 * (value - end[axis]) + after[axis] - before[axis])))) /
          2,
    );
  });
  const places = points.map(([x, y, z]) => new Vector3(x, y, z));

  return points.map(([, , , side, front, back], index) => {
    const at = places[index];
    const step = new Vector3().subVectors(
      places[Math.min(index + 1, count)],
      at,
    );
    const along = new Vector3()
      .subVectors(
        places[Math.min(index + 1, count)],
        places[Math.max(index - 1, 0)],
      )
      .normalize();
    const sideAxis = new Vector3(1, 0, 0)
      .addScaledVector(along, -along.x)
      .normalize();

    return {
      at,
      back,
      front,
      frontAxis: new Vector3().crossVectors(sideAxis, along),
      length: step.length(),
      side,
      sideAxis,
      step,
    };
  });
}

function smooth(ratio: number): number {
  return ratio * ratio * (3 - 2 * ratio);
}
