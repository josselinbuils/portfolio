import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { type BufferGeometry, type Vector3 } from 'three';

import { type Part } from './createParts';
import { MATERIALS } from './materials';

export type VehicleNode = {
  name: string;
  /** Where they are on the vehicle. */
  parts: Part[];
  /** What they turn around. */
  position: Vector3;
};

type Accessor = {
  componentType: number;
  count: number;
  max?: number[];
  min?: number[];
  normalized?: boolean;
  type: 'SCALAR' | 'VEC3' | 'VEC4';
};

const COMPRESSION = 'EXT_meshopt_compression';
/** In metres. */
const POSITION_STEP = 0.0001;
const SHORT = 5122;
const UNSIGNED_INT = 5125;
const UNSIGNED_SHORT = 5123;

await MeshoptEncoder.ready;

/** With a primitive per material in each node. */
export function createGlb(nodes: VehicleNode[]): Blob {
  const accessors: object[] = [];
  const bufferViews: object[] = [];
  const chunks: Uint8Array[] = [];
  let compressedLength = 0;
  let length = 0;

  const addAccessor = (
    data: ArrayBufferView,
    accessor: Accessor,
    filter = 'NONE',
  ): number => {
    const { count, type } = accessor;
    const { byteLength } = data;
    const byteStride = byteLength / count;
    const mode = type === 'SCALAR' ? 'TRIANGLES' : 'ATTRIBUTES';
    const chunk = MeshoptEncoder.encodeGltfBuffer(
      new Uint8Array(data.buffer, data.byteOffset, byteLength),
      count,
      byteStride,
      mode,
    );
    bufferViews.push({
      buffer: 1,
      byteLength,
      byteOffset: length,
      ...(mode === 'ATTRIBUTES' && { byteStride }),
      extensions: {
        [COMPRESSION]: {
          buffer: 0,
          byteLength: chunk.length,
          byteOffset: compressedLength,
          byteStride,
          count,
          filter,
          mode,
        },
      },
    });
    chunks.push(pad(chunk));
    compressedLength += chunks.at(-1)!.length;
    length += byteLength;

    return accessors.push({ ...accessor, bufferView: accessors.length }) - 1;
  };

  const materials = [
    ...new Set(
      nodes.flatMap(({ parts }) => parts.map(({ material }) => material)),
    ),
  ];
  const createPrimitive = (
    { geometry, material }: Part,
    { x, y, z }: Vector3,
  ) => {
    geometry.translate(-x, -y, -z);
    const { colors, count, indices, normals, positions } = quantize(geometry);
    const { max, min } = geometry.boundingBox!;
    const toSteps = (value: number) => Math.round(value / POSITION_STEP);

    return {
      attributes: {
        COLOR_0: addAccessor(colors, {
          componentType: UNSIGNED_SHORT,
          count,
          normalized: true,
          type: 'VEC4',
        }),
        NORMAL: addAccessor(
          MeshoptEncoder.encodeFilterOct(normals, count, 8, 10),
          { componentType: SHORT, count, normalized: true, type: 'VEC3' },
          'OCTAHEDRAL',
        ),
        POSITION: addAccessor(positions, {
          componentType: SHORT,
          count,
          max: max.toArray().map(toSteps),
          min: min.toArray().map(toSteps),
          type: 'VEC3',
        }),
      },
      indices: addAccessor(indices, {
        componentType: UNSIGNED_INT,
        count: indices.length,
        type: 'SCALAR',
      }),
      material: materials.indexOf(material),
    };
  };
  const meshes = nodes.map(({ parts, position }) => ({
    primitives: parts.map((part) => createPrimitive(part, position)),
  }));
  const requiredExtensions = [COMPRESSION, 'KHR_mesh_quantization'];
  const json = pad(
    new TextEncoder().encode(
      JSON.stringify({
        accessors,
        asset: { version: '2.0' },
        buffers: [
          { byteLength: compressedLength },
          {
            byteLength: length,
            extensions: { [COMPRESSION]: { fallback: true } },
          },
        ],
        bufferViews,
        extensionsRequired: requiredExtensions,
        extensionsUsed: [
          ...requiredExtensions,
          'KHR_materials_clearcoat',
          'KHR_materials_specular',
        ],
        materials: materials.map((name) => ({ name, ...MATERIALS[name] })),
        meshes,
        nodes: nodes.flatMap(({ name, position }, mesh) => [
          {
            children: [2 * mesh + 1],
            name,
            translation: position.toArray(),
          },
          {
            mesh,
            name: `${name} mesh`,
            scale: [POSITION_STEP, POSITION_STEP, POSITION_STEP],
          },
        ]),
        scene: 0,
        scenes: [{ nodes: nodes.map((_, index) => 2 * index) }],
      }),
    ),
    ' ',
  );

  return new Blob([
    getAscii('glTF'),
    new Uint32Array([2, 28 + json.length + compressedLength, json.length]),
    getAscii('JSON'),
    json,
    new Uint32Array([compressedLength]),
    getAscii('BIN\0'),
    ...chunks,
  ] as BlobPart[]);
}

function getAscii(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** The parts of the file start at multiples of 4. */
function pad(bytes: Uint8Array, filler = '\0'): Uint8Array {
  const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
  padded.fill(filler.charCodeAt(0));
  padded.set(bytes);

  return padded;
}

/** In the order that compresses best, with four values for each vertex. */
function quantize(geometry: BufferGeometry) {
  const { color, normal, position } = geometry.attributes;
  const indices = Uint32Array.from(geometry.index!.array);
  const [order, count] = MeshoptEncoder.reorderMesh(indices, true, true);
  const colors = new Uint16Array(4 * count);
  const normals = new Float32Array(4 * count);
  const positions = new Int16Array(4 * count);

  order.forEach((newVertex, vertex) => {
    for (let axis = 0; axis < 4; axis++) {
      const index = 4 * newVertex + axis;

      // 12 bits are enough, and compress better
      colors[index] = Math.round(4095 * color.getComponent(vertex, axis)) * 16;

      if (axis < 3) {
        normals[index] = normal.getComponent(vertex, axis);
        positions[index] = Math.round(
          position.getComponent(vertex, axis) / POSITION_STEP,
        );
      }
    }
  });
  geometry.computeBoundingBox();

  return { colors, count, indices, normals, positions };
}
