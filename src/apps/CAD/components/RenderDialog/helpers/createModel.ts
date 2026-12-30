import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  Vector3,
} from 'three';

import { type MaterialId } from '../../../types/Feature';
import { type ShownBody } from '../../Viewport/helpers/Scene3D';

/** Half of the diagonal of its box, for the size of the studios. */
const SIZE = 23;

/** Closer to the real ones than the materials of the 3D view, which has no reflections. */
const MATERIALS: Record<MaterialId, MeshPhysicalMaterialParameters> = {
  aluminium: { metalness: 1, roughness: 0.38 },
  brass: { metalness: 1, roughness: 0.22 },
  copper: { metalness: 1, roughness: 0.22 },
  glass: { ior: 1.5, roughness: 0.02, thickness: 1, transmission: 1 },
  matte: { roughness: 0.95 },
  plastic: { roughness: 0.42 },
  rubber: { roughness: 0.8 },
  steel: { metalness: 1, roughness: 0.26 },
};

/** The bodies with the vertical axis of three.js, on the floor and always of the same size. */
export function createModel(bodies: ShownBody[]): Group {
  const box = new Box3();
  bodies.forEach(({ body: { vertices } }) =>
    box.union(new Box3().setFromArray(vertices)),
  );
  const center = box.getCenter(new Vector3());
  const model = new Group();

  model.rotation.x = -Math.PI / 2;
  model.scale.setScalar(
    SIZE / Math.max(box.getSize(new Vector3()).length() / 2, 1e-3),
  );
  model.position
    .set(-center.x, -box.min.z, center.y)
    .multiplyScalar(model.scale.x);

  for (const { body, look } of bodies) {
    const material = MATERIALS[look.material];
    const mesh = new Mesh(
      new BufferGeometry()
        .setAttribute('position', new BufferAttribute(body.vertices, 3))
        .setAttribute('normal', new BufferAttribute(body.normals, 3))
        // The renderers change the order of the triangles
        .setIndex(new BufferAttribute(body.triangles.slice(), 1)),
      new MeshPhysicalMaterial({
        ...material,
        color: look.color,
        side: DoubleSide,
      }),
    );
    mesh.castShadow = !material.transmission;
    mesh.receiveShadow = mesh.castShadow;
    model.add(mesh);
  }
  model.updateMatrixWorld();

  return model;
}
