import {
  type BufferGeometry,
  DoubleSide,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  type Object3D,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { type Stand, VEHICLES } from '@/apps/Garage/vehicles';

/** In the picture of the garage, by id. */
const PLACES: Record<string, Pick<Stand, 'turn' | 'x' | 'z'>> = {
  'honda-e': { turn: 0.45, x: -3.8, z: -0.2 },
  'mazda-mx-5': { turn: 0.5, x: -1.1, z: 0.3 },
  'triumph-street-triple': { turn: 0.75, x: 1.45, z: 0.8 },
  'yamaha-xt500': { turn: 0.75, x: 3.5, z: 0.8 },
};

/** The ones of the app, at their place. */
export function loadVehicles(): Promise<Object3D[]> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

  return Promise.all(
    VEHICLES.map(async ({ id, modelUrl }) => {
      const { scene } = await loader.loadAsync(modelUrl);
      const { turn, x, z } = PLACES[id];

      scene.position.set(x, 0, z);
      scene.rotation.y = turn;
      scene.traverse((object) => {
        if (object instanceof Mesh) {
          prepareMesh(object as Mesh<BufferGeometry, Material>);
        }
      });
      return scene;
    }),
  );
}

function prepareMesh(mesh: Mesh<BufferGeometry, Material>): void {
  const { color } = mesh.geometry.attributes;

  // The occlusion is only for the app
  for (let index = 0; index < color.count; index++) {
    color.setW(index, 1);
  }
  if (mesh.material.name === 'glass') {
    mesh.material = new MeshPhysicalMaterial({
      ior: 1.5,
      roughness: 0.02,
      side: DoubleSide,
      thickness: 1,
      transmission: 1,
      vertexColors: true,
    });
  }
}
