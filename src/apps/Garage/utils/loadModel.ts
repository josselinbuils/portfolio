import {
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  ShaderChunk,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** The alpha of the colors is the part of the light around that gets there. */
const OCCLUSION = ShaderChunk.aomap_fragment
  .replace('#ifdef USE_AOMAP', '#if 1')
  .replace(
    /float ambientOcclusion = .+;/,
    'float ambientOcclusion = vColor.a;',
  );
/** The color of a glass is what it lets through, and what it reflects is as visible as on any other material. */
export const GLASS = `
  float cover = min(1.0 - luminance(diffuseColor.rgb) + luminance(totalSpecular), 1.0);
  gl_FragColor = vec4(totalSpecular / max(cover, 0.01), cover * diffuseColor.a);
`;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** One of the models made by the scripts of tools/garage. */
export async function loadModel(url: string): Promise<Object3D> {
  const { scene } = await loader.loadAsync(url);

  scene.traverse((object) => {
    if (object instanceof Mesh) {
      prepareMaterial(object.material as MeshStandardMaterial);
    }
  });
  return scene;
}

function prepareMaterial(material: MeshStandardMaterial): void {
  const isGlass = material.name === 'glass';

  material.customProgramCacheKey = () => `garage-${isGlass}`;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <aomap_fragment>', OCCLUSION)
      .replace(
        '#include <opaque_fragment>',
        isGlass ? GLASS : '#include <opaque_fragment>',
      );
  };
}
