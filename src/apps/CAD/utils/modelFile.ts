import { type MeshoptEncoder } from 'meshoptimizer/encoder';

import { type Point3 } from '../types/Feature';
import { type Body, type Model } from '../types/Model';

type Grid = { origin: Point3; step: number };

/** Comes first, then the vertices, normals, triangles and lines of all the bodies. */
type Header = Omit<Model, 'bodies'> & {
  bodies: SavedBody[];
  format: number;
  /** In bytes, of what comes next. */
  lengths: number[];
};

type SavedBody = Grid &
  Pick<Body, 'edges' | 'faces' | 'id'> & {
    /** Numbers of points, of indices for the triangles. */
    counts: { lines: number; triangles: number; vertices: number };
  };

/** To change with the types of the models: the files of the other formats are ignored. */
const FORMAT = 1;

const GRID_SIZE = 2 ** 16 - 1;
const INDEX_BYTES = 4;
const LENGTH_BYTES = 4;
const NORMAL_BITS = 10;
const NORMAL_SIZE = 2 ** 15 - 1;
/** The points and the normals are padded with a fourth number. */
const POINT_BYTES = 8;
/** As many digits as the hash codes. */
const PRECISION = 10;
const UNUSED = 2 ** 32 - 1;

export async function decodeModel(
  file: ArrayBuffer,
): Promise<Model | undefined> {
  const { MeshoptDecoder } =
    await import('three/addons/libs/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;

  let start = LENGTH_BYTES;
  const take = (length: number) => {
    start += length;
    return new Uint8Array(file, start - length, length);
  };
  const { bodies, format, lengths, ...model } = JSON.parse(
    new TextDecoder().decode(take(new DataView(file).getUint32(0))),
  ) as Header;

  if (format !== FORMAT) {
    return;
  }
  const decode = (
    index: number,
    key: keyof SavedBody['counts'],
    filter?: string,
  ): ArrayBuffer => {
    const [mode, size] =
      key === 'triangles'
        ? ['TRIANGLES', INDEX_BYTES]
        : ['ATTRIBUTES', POINT_BYTES];
    const count = bodies.reduce((total, { counts }) => total + counts[key], 0);
    const target = new Uint8Array(count * size);
    const source = take(lengths[index]);

    MeshoptDecoder.decodeGltfBuffer(target, count, size, source, mode, filter);
    return target.buffer;
  };
  const vertices = new Uint16Array(decode(0, 'vertices'));
  const normals = new Int16Array(decode(1, 'vertices', 'OCTAHEDRAL'));
  const triangles = new Uint32Array(decode(2, 'triangles'));
  const lines = new Uint16Array(decode(3, 'lines'));
  const starts = { lines: 0, triangles: 0, vertices: 0 };

  return {
    ...model,
    bodies: bodies.map(({ counts, edges, faces, id, origin, step }) => {
      const body: Body = {
        edges,
        faces,
        id,
        lines: unpad(lines, starts.lines, counts.lines, step, origin),
        normals: unpad(
          normals,
          starts.vertices,
          counts.vertices,
          1 / NORMAL_SIZE,
        ),
        triangles: triangles.slice(
          starts.triangles,
          starts.triangles + counts.triangles,
        ),
        vertices: unpad(
          vertices,
          starts.vertices,
          counts.vertices,
          step,
          origin,
        ),
      };
      starts.lines += counts.lines;
      starts.triangles += counts.triangles;
      starts.vertices += counts.vertices;

      return body;
    }),
  };
}

/**
 * Compressed. The points are slightly moved, which is not seen, as they are only
 * shown until the bodies are built.
 */
export async function encodeModel(model: Model): Promise<Blob> {
  const { MeshoptEncoder } = await import('meshoptimizer/encoder');
  await MeshoptEncoder.ready;

  const bodies = model.bodies.map((body) => reorder(body, MeshoptEncoder));
  const grids = bodies.map(getGrid);
  const encode = (
    data: Uint8Array | Uint16Array | Uint32Array,
    mode = 'ATTRIBUTES',
    size = POINT_BYTES,
  ) =>
    MeshoptEncoder.encodeGltfBuffer(
      new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
      data.byteLength / size,
      size,
      mode,
    );
  const snap = (key: 'lines' | 'vertices') =>
    new Uint16Array(
      pad(
        bodies.map((body) => body[key]),
        (value, axis, index) =>
          Math.round((value - grids[index].origin[axis]) / grids[index].step),
      ),
    );
  const normals = pad(
    bodies.map((body) => body.normals),
    (value) => value,
  );
  const chunks = [
    encode(snap('vertices')),
    encode(
      MeshoptEncoder.encodeFilterOct(
        normals,
        normals.length / 4,
        POINT_BYTES,
        NORMAL_BITS,
      ),
    ),
    encode(
      join(bodies.map(({ triangles }) => triangles)),
      'TRIANGLES',
      INDEX_BYTES,
    ),
    encode(snap('lines')),
  ];
  const header = new TextEncoder().encode(
    JSON.stringify(
      {
        ...model,
        bodies: bodies.map(
          ({ edges, faces, id, lines, triangles, vertices }, index) => ({
            ...grids[index],
            counts: {
              lines: lines.length / 3,
              triangles: triangles.length,
              vertices: vertices.length / 3,
            },
            edges,
            faces,
            id,
          }),
        ),
        format: FORMAT,
        lengths: chunks.map(({ length }) => length),
      } satisfies Header,
      (_, value: unknown) =>
        typeof value === 'number'
          ? Number(value.toPrecision(PRECISION))
          : value,
    ),
  );
  const length = new DataView(new ArrayBuffer(LENGTH_BYTES));
  length.setUint32(0, header.length);

  return new Response(
    new Blob([length, header, ...(chunks as Uint8Array<ArrayBuffer>[])])
      .stream()
      .pipeThrough(new CompressionStream('gzip')),
  ).blob();
}

/** Holds all the points of a body. */
function getGrid({ lines, vertices }: Body): Grid {
  const min: Point3 = [Infinity, Infinity, Infinity];
  const max: Point3 = [-Infinity, -Infinity, -Infinity];

  for (const points of [lines, vertices]) {
    points.forEach((value, index) => {
      const axis = index % 3;
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    });
  }
  return {
    origin: min,
    step: Math.max(...max.map((value, axis) => value - min[axis])) / GRID_SIZE,
  };
}

function join(arrays: Uint32Array[]): Uint32Array {
  const result = new Uint32Array(
    arrays.reduce((total, { length }) => total + length, 0),
  );
  let start = 0;

  for (const array of arrays) {
    result.set(array, start);
    start += array.length;
  }
  return result;
}

/** Joins the points of the bodies, with a fourth number after each one. */
function pad(
  bodies: Float32Array[],
  convert: (value: number, axis: number, bodyIndex: number) => number,
): Float32Array {
  const count = bodies.reduce((total, { length }) => total + length / 3, 0);
  const result = new Float32Array(count * 4);
  let start = 0;

  bodies.forEach((points, bodyIndex) => {
    for (let index = 0; index < points.length; index += 3) {
      for (let axis = 0; axis < 3; axis++) {
        result[start + axis] = convert(points[index + axis], axis, bodyIndex);
      }
      start += 4;
    }
  });
  return result;
}

/**
 * Changes the order of the triangles inside each face, which takes a third less
 * room. Each face has its own vertices.
 */
function reorder(body: Body, encoder: typeof MeshoptEncoder): Body {
  const normals = new Float32Array(body.normals.length);
  const triangles = new Uint32Array(body.triangles.length);
  const vertices = new Float32Array(body.vertices.length);
  let vertexCount = 0;

  for (const { count, start } of body.faces) {
    const indices = body.triangles.slice(start, start + count);
    const first = indices.reduce((a, b) => Math.min(a, b), Infinity);
    const faceIndices = indices.map((index) => index - first);
    const [positions, faceVertexCount] = encoder.reorderMesh(
      faceIndices,
      true,
      true,
    );

    positions.forEach((position, index) => {
      if (position !== UNUSED) {
        const from = (first + index) * 3;
        const to = (vertexCount + position) * 3;
        normals.set(body.normals.subarray(from, from + 3), to);
        vertices.set(body.vertices.subarray(from, from + 3), to);
      }
    });
    faceIndices.forEach((index, position) => {
      triangles[start + position] = vertexCount + index;
    });
    vertexCount += faceVertexCount;
  }
  return {
    ...body,
    normals: normals.subarray(0, vertexCount * 3),
    triangles,
    vertices: vertices.subarray(0, vertexCount * 3),
  };
}

/** Points from a number of them, without their fourth number. */
function unpad(
  data: Int16Array | Uint16Array,
  start: number,
  count: number,
  step: number,
  origin: Point3 = [0, 0, 0],
): Float32Array {
  const result = new Float32Array(count * 3);

  for (let index = 0; index < count; index++) {
    for (let axis = 0; axis < 3; axis++) {
      result[index * 3 + axis] =
        data[(start + index) * 4 + axis] * step + origin[axis];
    }
  }
  return result;
}
