import {
  BufferAttribute,
  BufferGeometry,
  type Material,
  Mesh,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';

import { createGlb } from './createGlb';

vi.mock('@/apps/shared/utils/toBlob', () => ({
  toBlob: () => Promise.resolve(new Blob(['picture'])),
}));

describe('createGlb', () => {
  const createTriangle = (x: number) =>
    new BufferGeometry()
      .setAttribute(
        'color',
        new BufferAttribute(
          new Float32Array([1, 0, 0, 0.25, 1, 0, 0, 0.5, 1, 0, 0, 1]),
          4,
        ),
      )
      .setAttribute(
        'normal',
        new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3),
      )
      .setAttribute(
        'position',
        new BufferAttribute(
          new Float32Array([x, 0.5, 0, x, 0.5, 2, x + 1, 0.5, 0]),
          3,
        ),
      )
      .setIndex([0, 1, 2]);

  it('makes a file that the app can read', async () => {
    const file = await createGlb([
      {
        name: 'body',
        parts: [
          { geometry: createTriangle(-1.9543), material: 'paint' },
          { geometry: createTriangle(0.5), material: 'glass' },
        ],
        position: new Vector3(0, 0, 1),
      },
      {
        name: 'wheel front',
        parts: [{ geometry: createTriangle(0), material: 'paint' }],
        position: new Vector3(),
      },
    ]);
    const { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(await file.arrayBuffer(), '');
    scene.updateMatrixWorld();

    const meshes: Mesh<BufferGeometry, Material>[] = [];
    scene.traverse((object) => {
      if (object instanceof Mesh) {
        meshes.push(object as Mesh<BufferGeometry, Material>);
      }
    });
    const [{ geometry, material, matrixWorld }] = meshes;
    const { color, normal, position } = geometry.attributes;
    const vertices = Array.from({ length: position.count }, (_, index) => ({
      light: color.getW(index),
      normal: new Vector3().fromBufferAttribute(normal, index).toArray(),
      position: new Vector3()
        .fromBufferAttribute(position, index)
        .applyMatrix4(matrixWorld)
        .toArray(),
    }));

    expect(scene.children.map(({ name }) => name)).toEqual([
      'body',
      'wheel_front',
    ]);
    expect(meshes).toHaveLength(3);
    expect(material).toMatchObject({
      clearcoat: 1,
      name: 'paint',
      roughness: 0.35,
    });
    expect(vertices).toHaveLength(3);
    [
      { light: 0.25, position: [-1.9543, 0.5, 0] },
      { light: 0.5, position: [-1.9543, 0.5, 2] },
      { light: 1, position: [-0.9543, 0.5, 0] },
    ].forEach((expected) => {
      const vertex = vertices.find(
        ({ light }) => Math.abs(light - expected.light) < 0.001,
      );
      expected.position.forEach((value, axis) =>
        expect(vertex?.position[axis]).toBeCloseTo(value, 5),
      );
      expect(vertex?.normal[1]).toBeCloseTo(1, 2);
    });
  });

  it('keeps the picture of a part, apart from the others of the same material', async () => {
    const geometry = createTriangle(0).setAttribute(
      'uv',
      new BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0]), 2),
    );
    const file = await createGlb([
      {
        name: 'body',
        parts: [
          { geometry: createTriangle(0), material: 'label' },
          {
            geometry,
            material: 'label',
            picture: {} as HTMLCanvasElement,
          },
        ],
        position: new Vector3(),
      },
    ]);
    const bytes = new DataView(await file.arrayBuffer());
    const json = JSON.parse(
      new TextDecoder().decode(
        new Uint8Array(bytes.buffer, 20, bytes.getUint32(12, true)),
      ),
    ) as {
      images: object[];
      materials: { pbrMetallicRoughness: object }[];
      meshes: { primitives: { attributes: object; material: number }[] }[];
    };

    expect(json.images).toHaveLength(1);
    expect(
      json.meshes[0].primitives.map(({ attributes, material }) => [
        'TEXCOORD_0' in attributes,
        'baseColorTexture' in json.materials[material].pbrMetallicRoughness,
      ]),
    ).toEqual([
      [false, false],
      [true, true],
    ]);
  });
});
