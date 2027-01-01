import { type Box3, BufferAttribute, BufferGeometry, Color } from 'three';

import { type Field } from './fields';

/** Where a surface has another color: where its field is negative. */
export type Patch = {
  color: string;
  field: Field;
  /** Above the rest of the surface, in metres. */
  height?: number;
};

/** In cells. */
const BLOCK = 8;
/** The fields are not exact: what may be wrong in the distances. */
const MARGIN = 1.7;
/** Of the edges of what is above the rest, in metres. */
const EDGE = 0.003;
/** The three corners next to the first one of a cell, and the two axes around each of them. */
const AXES = [0, 1, 2].map((axis) => [axis, (axis + 1) % 3, (axis + 2) % 3]);

/** Gives its colors to a surface, and cuts its triangles where they change. */
export function paint(
  geometry: BufferGeometry,
  color: string,
  patches: Patch[],
  getWear: Field = () => 1,
): BufferGeometry {
  const normals = Array.from(geometry.attributes.normal.array);
  const positions = Array.from(geometry.attributes.position.array);
  const indices = Array.from(geometry.index!.array);
  /** The first color is the main one. */
  let triangles = Array.from({ length: indices.length / 3 }, (_, index) => ({
    corners: indices.slice(3 * index, 3 * index + 3),
    paint: 0,
  }));

  patches.forEach(({ field }, patchIndex) => {
    const distances: number[] = [];
    const cuts = new Map<string, number>();
    const getDistance = (vertex: number) =>
      (distances[vertex] ??= field(
        positions[3 * vertex],
        positions[3 * vertex + 1],
        positions[3 * vertex + 2],
      ));
    const cut = (from: number, to: number) => {
      const [start, end] = from < to ? [from, to] : [to, from];
      const key = `${start} ${end}`;
      let vertex = cuts.get(key);

      if (vertex === undefined) {
        const ratio =
          getDistance(start) / (getDistance(start) - getDistance(end));

        vertex = positions.length / 3;
        cuts.set(key, vertex);

        for (const values of [normals, positions]) {
          for (let axis = 0; axis < 3; axis++) {
            const value = values[3 * start + axis];
            values.push(value + ratio * (values[3 * end + axis] - value));
          }
        }
      }
      return vertex;
    };

    triangles = triangles.flatMap((triangle) => {
      const { corners, paint: oldPaint } = triangle;
      const isInside = corners.map((vertex) => getDistance(vertex) < 0);
      const insideCount = isInside.filter(Boolean).length;
      const newPaint = patchIndex + 1;

      if (insideCount === 0 || insideCount === 3) {
        return insideCount ? { corners, paint: newPaint } : triangle;
      }
      const alone = isInside.indexOf(insideCount === 1);
      const [a, b, c] = [0, 1, 2].map((shift) => corners[(alone + shift) % 3]);
      const ab = cut(a, b);
      const ac = cut(a, c);
      const [alonePaint, otherPaint] =
        insideCount === 1 ? [newPaint, oldPaint] : [oldPaint, newPaint];

      return [
        { corners: [a, ab, ac], paint: alonePaint },
        { corners: [ab, b, c], paint: otherPaint },
        { corners: [ab, c, ac], paint: otherPaint },
      ];
    });
  });

  const paints = [color, ...patches.map((patch) => patch.color)].map((name) =>
    new Color(name).toArray(),
  );
  const painted = { colors: [], indices: [], normals: [], positions: [] } as {
    [name: string]: number[];
  };
  const vertices = new Map<number, number>();

  for (const { corners, paint: paintIndex } of triangles) {
    for (const corner of corners) {
      const key = corner * paints.length + paintIndex;
      let vertex = vertices.get(key);

      if (vertex === undefined) {
        const place = positions.slice(3 * corner, 3 * corner + 3);
        const wear = getWear(place[0], place[1], place[2]);

        vertex = vertices.size;
        vertices.set(key, vertex);
        // The alpha is the part of the light that gets there
        painted.colors.push(...paints[paintIndex].map((c) => c * wear), 1);
        painted.normals.push(...normals.slice(3 * corner, 3 * corner + 3));
        painted.positions.push(...place);
      }
      painted.indices.push(vertex);
    }
  }
  return new BufferGeometry()
    .setAttribute(
      'color',
      new BufferAttribute(new Float32Array(painted.colors), 4),
    )
    .setAttribute(
      'normal',
      new BufferAttribute(new Float32Array(painted.normals), 3),
    )
    .setAttribute(
      'position',
      new BufferAttribute(new Float32Array(painted.positions), 3),
    )
    .setIndex(new BufferAttribute(new Uint32Array(painted.indices), 1));
}

/** Triangles on the surface of a field, from a grid of cells of a size in metres. */
export function polygonise(
  field: Field,
  { max, min }: Box3,
  cell: number,
): BufferGeometry {
  const size = [max.x - min.x, max.y - min.y, max.z - min.z].map(
    (length) => Math.ceil(length / cell / BLOCK) * BLOCK,
  );
  const strides = [1, size[0] + 1, (size[0] + 1) * (size[1] + 1)];
  const distances = measure(field, [min.x, min.y, min.z], size, strides, cell);
  const vertexIds = new Int32Array(distances.length).fill(-1);
  const indices: number[] = [];
  const normals: number[] = [];
  const positions: number[] = [];

  forEachCell(size, strides, (index, place) => {
    const crossing = findCrossing(distances, index, strides);

    if (crossing) {
      const point = crossing.map(
        (offset, axis) =>
          [min.x, min.y, min.z][axis] + (place[axis] + offset) * cell,
      );
      vertexIds[index] = positions.length / 3;
      normals.push(...moveToSurface(field, point, cell));
      positions.push(...point);
    }
  });
  forEachCell(size, strides, (index, place) => {
    for (const [axis, second, third] of AXES) {
      const start = distances[index];
      const end = distances[index + strides[axis]];

      if (place[second] === 0 || place[third] === 0 || start < 0 === end < 0) {
        continue;
      }
      const corners = [
        index - strides[second] - strides[third],
        index - strides[third],
        index,
        index - strides[second],
      ].map((cellIndex) => vertexIds[cellIndex]);

      if (corners.includes(-1)) {
        continue;
      }
      const [a, b, c, d] = start < 0 ? corners : corners.toReversed();
      const getLength = (from: number, to: number) =>
        Math.hypot(
          ...[0, 1, 2].map(
            (shift) => positions[3 * from + shift] - positions[3 * to + shift],
          ),
        );

      if (getLength(a, c) < getLength(b, d)) {
        indices.push(a, b, c, a, c, d);
      } else {
        indices.push(a, b, d, b, c, d);
      }
    }
  });

  return new BufferGeometry()
    .setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
    .setAttribute(
      'position',
      new BufferAttribute(new Float32Array(positions), 3),
    )
    .setIndex(new BufferAttribute(new Uint32Array(indices), 1));
}

/** A surface with the heights of its patches. */
export function raise(field: Field, patches: Patch[]): Field {
  const raisedPatches = patches.filter(({ height }) => height);

  return (x, y, z) => {
    let distance = field(x, y, z);

    if (Math.abs(distance) < 0.03) {
      for (const { field: patchField, height = 0 } of raisedPatches) {
        const depth = -patchField(x, y, z) / EDGE;
        distance -= height * Math.min(Math.max(depth, 0), 1);
      }
    }
    return distance;
  };
}

/** The middle of where the edges of a cell go through the surface, from 0 to 1. */
function findCrossing(
  distances: Float32Array,
  index: number,
  strides: number[],
): number[] | undefined {
  const sum = [0, 0, 0];
  let count = 0;

  for (const [axis, second, third] of AXES) {
    for (let corner = 0; corner < 4; corner++) {
      const secondStep = corner & 1;
      const thirdStep = corner >> 1;
      const startIndex =
        index + secondStep * strides[second] + thirdStep * strides[third];
      const start = distances[startIndex];
      const end = distances[startIndex + strides[axis]];

      if (start < 0 !== end < 0) {
        count++;
        sum[axis] += start / (start - end);
        sum[second] += secondStep;
        sum[third] += thirdStep;
      }
    }
  }
  return count ? sum.map((value) => value / count) : undefined;
}

function forEachCell(
  size: number[],
  strides: number[],
  visit: (index: number, place: number[]) => void,
): void {
  for (let z = 0; z < size[2]; z++) {
    for (let y = 0; y < size[1]; y++) {
      for (let x = 0; x < size[0]; x++) {
        visit(x + y * strides[1] + z * strides[2], [x, y, z]);
      }
    }
  }
}

function getSlope(field: Field, [x, y, z]: number[], step: number): number[] {
  return [
    field(x + step, y, z) - field(x - step, y, z),
    field(x, y + step, z) - field(x, y - step, z),
    field(x, y, z + step) - field(x, y, z - step),
  ].map((rise) => rise / (2 * step));
}

/** At the corners of the cells. What is far from the surface only has the right sign. */
function measure(
  field: Field,
  origin: number[],
  size: number[],
  strides: number[],
  cell: number,
): Float32Array {
  const distances = new Float32Array(strides[2] * (size[2] + 1)).fill(1);
  const range = (MARGIN * Math.sqrt(3) * BLOCK * cell) / 2;

  for (let z = 0; z <= size[2]; z += BLOCK) {
    for (let y = 0; y <= size[1]; y += BLOCK) {
      for (let x = 0; x <= size[0]; x += BLOCK) {
        const distance = field(
          origin[0] + (x + BLOCK / 2) * cell,
          origin[1] + (y + BLOCK / 2) * cell,
          origin[2] + (z + BLOCK / 2) * cell,
        );
        const isFar = Math.abs(distance) > range;

        for (let k = z; k < Math.min(z + BLOCK, size[2] + 1); k++) {
          for (let j = y; j < Math.min(y + BLOCK, size[1] + 1); j++) {
            for (let i = x; i < Math.min(x + BLOCK, size[0] + 1); i++) {
              distances[i + j * strides[1] + k * strides[2]] = isFar
                ? distance
                : field(
                    origin[0] + i * cell,
                    origin[1] + j * cell,
                    origin[2] + k * cell,
                  );
            }
          }
        }
      }
    }
  }
  return distances;
}

/** @returns The normal there. */
function moveToSurface(field: Field, point: number[], cell: number): number[] {
  for (let round = 0; round < 3; round++) {
    const slope = getSlope(field, point, cell / 4);
    const steepness = Math.max(Math.hypot(...slope) ** 2, 0.1);
    const move = Math.min(
      Math.max(field(point[0], point[1], point[2]) / steepness, -cell / 2),
      cell / 2,
    );
    slope.forEach((value, axis) => {
      point[axis] -= value * move;
    });
  }
  const slope = getSlope(field, point, cell / 2);
  const length = Math.hypot(...slope) || 1;

  return slope.map((value) => value / length);
}
