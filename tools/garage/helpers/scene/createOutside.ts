import {
  CubeCamera,
  DataTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  FloatType,
  HalfFloatType,
  HemisphereLight,
  LinearFilter,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  WebGLCubeRenderTarget,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

import { createBarriers } from '@/apps/Garage/components/Race/helpers/createBarriers';
import { createGround } from '@/apps/Garage/components/Race/helpers/createGround';
import {
  createSky,
  SUN_COLOR,
  SUN_DIRECTION,
  SUN_INTENSITY,
} from '@/apps/Garage/components/Race/helpers/createSky';
import { createTrees } from '@/apps/Garage/components/Race/helpers/createTrees';
import { getHeight } from '@/apps/Garage/components/Race/helpers/getHeight';
import { type Size } from '@/platform/interfaces/Size';

/** Compared to the inside of the garage. */
const BRIGHTNESS = 2.2;
/** Of the garage that is next to the track, in metres: it also looks towards us. */
const DOOR = { x: -2.2, z: -24 };
const SIZE: Size = { height: 2048, width: 4096 };

const vertexShader = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const fragmentShader = `
  #include <common>

  uniform float brightness;
  uniform samplerCube cube;
  varying vec2 vUv;

  void main() {
    vec2 angles = (vUv - 0.5) * vec2(PI2, PI);
    vec3 direction = vec3(cos(angles.y) * cos(angles.x), sin(angles.y), cos(angles.y) * sin(angles.x));
    gl_FragColor = vec4(brightness * textureCube(cube, direction).rgb, 1.0);
  }
`;

/** The track of the race, all around the door. */
export function createOutside(): DataTexture {
  const { height, width } = SIZE;
  const renderer = new WebGLRenderer();
  const sun = new DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  const cube = new WebGLCubeRenderTarget(height, { type: HalfFloatType });
  const camera = new CubeCamera(0.3, 1600, cube);
  const target = new WebGLRenderTarget(width, height, { type: FloatType });
  const pixels = new Float32Array(4 * width * height);

  sun.position.copy(SUN_DIRECTION);
  camera.position.set(DOOR.x, getHeight(DOOR.x, DOOR.z) + 1.2, DOOR.z);
  camera.update(
    renderer,
    new Scene().add(
      createSky(),
      createGround(),
      createBarriers(),
      createTrees(),
      sun,
      new HemisphereLight('#bcd0e6', '#4a4a30', 2),
    ),
  );
  renderer.setRenderTarget(target);
  new FullScreenQuad(
    new ShaderMaterial({
      fragmentShader,
      uniforms: {
        brightness: { value: BRIGHTNESS },
        cube: { value: cube.texture },
      },
      vertexShader,
    }),
  ).render(renderer);
  renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
  renderer.dispose();

  const outside = new DataTexture(pixels, width, height, RGBAFormat, FloatType);
  outside.magFilter = LinearFilter;
  outside.mapping = EquirectangularReflectionMapping;
  outside.minFilter = LinearFilter;
  outside.needsUpdate = true;

  return outside;
}
