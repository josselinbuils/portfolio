import {
  AmbientLight,
  CustomBlending,
  DirectionalLight,
  FloatType,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  NoBlending,
  OneFactor,
  PCFShadowMap,
  ShaderMaterial,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

import { type Engine, PICTURE_SIZE, type Stage } from './Engine';
import { getLampAxes } from './getLampAxes';
import { getLamps } from './studios';

/** From the lamps to the middle of the model. */
const DISTANCE = 60;
/** What the soft edges of the lamps leave of their light. */
const LAMP_LOSS = 0.88;
const MIDDLE = 12;
const PASSES = 600;
const PASSES_PER_FRAME = 12;
const SHADOW_RADIUS = 40;
const SHADOW_SIZE = 4096;

/**
 * Average of many quick pictures, each one with the light coming from another
 * point of the lamps and of the sky. For the browsers without WebGPU.
 */
export function createRasterizer(): Engine {
  const { height, width } = PICTURE_SIZE;
  const renderer = new WebGLRenderer({ alpha: true });
  renderer.setSize(width, height, false);
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;

  const picture = new WebGLRenderTarget(width, height, {
    samples: 4,
    type: HalfFloatType,
  });
  const sum = new WebGLRenderTarget(width, height, {
    depthBuffer: false,
    type: FloatType,
  });
  const adder = new FullScreenQuad(
    new MeshBasicMaterial({
      blendDst: OneFactor,
      blending: CustomBlending,
      blendSrc: OneFactor,
      depthTest: false,
      map: picture.texture,
      toneMapped: false,
      transparent: true,
    }),
  );
  const average = new ShaderMaterial({
    blending: NoBlending,
    depthTest: false,
    fragmentShader: `
      uniform float passes;
      uniform sampler2D sum;
      varying vec2 vUv;

      void main() {
        vec4 color = texture2D(sum, vUv) / passes;
        gl_FragColor = vec4(color.rgb / max(color.a, 1e-4), color.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb *= gl_FragColor.a;
      }
    `,
    uniforms: { passes: { value: 0 }, sum: { value: sum.texture } },
    vertexShader: `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
  });
  const averager = new FullScreenQuad(average);
  const lampLight = createLight();
  const skyLight = createLight();
  const ambientLight = new AmbientLight();
  let passes = 0;
  let stage: Stage | undefined;

  function addPass({ camera, scene, studio }: Stage): void {
    const lamps = getLamps(studio);
    const lamp = lamps[passes % lamps.length];
    const { normal, x, y } = getLampAxes(lamp);
    const point = Math.floor(passes / lamps.length) + 1;
    const [u, v] = [getHalton(point, 2), getHalton(point, 3)];
    const lampX = (2 * u - 1) * lamp.size;
    const lampY = (2 * v - 1) * lamp.size;
    const angle = 2 * Math.PI * u;
    const radius = Math.sqrt(1 - v * v);

    // Each lamp lights one picture out of three, with the flux of its square
    lampLight.intensity =
      (lamps.length * (2 * lamp.size) ** 2 * lamp.power * LAMP_LOSS) /
      (1 + lampX * lampX + lampY * lampY) ** 1.5;
    lampLight.position
      .copy(normal)
      .addScaledVector(x, lampX)
      .addScaledVector(y, lampY)
      .setLength(DISTANCE)
      .add(lampLight.target.position);
    skyLight.intensity = studio.ambient * (0.55 + 0.45 * v) * 2 * Math.PI;
    skyLight.position
      .set(radius * Math.cos(angle), v, radius * Math.sin(angle))
      .multiplyScalar(DISTANCE)
      .add(skyLight.target.position);

    // Smooths the edges
    camera.setViewOffset(
      width,
      height,
      getHalton(passes + 1, 5) - 0.5,
      getHalton(passes + 1, 7) - 0.5,
      width,
      height,
    );
    renderer.setRenderTarget(picture);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(sum);

    if (passes === 0) {
      renderer.clear();
    }
    adder.render(renderer);
    camera.clearViewOffset();
    passes++;
  }

  return {
    canvas: renderer.domElement,
    dispose: () => {
      picture.dispose();
      sum.dispose();
      adder.dispose();
      averager.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
    drawFrame: () => {
      if (!stage) {
        return 0;
      }
      for (let pass = 0; pass < PASSES_PER_FRAME && passes < PASSES; pass++) {
        addPass(stage);
      }
      average.uniforms.passes.value = passes;
      renderer.setRenderTarget(null);
      renderer.clear();
      averager.render(renderer);

      return passes / PASSES;
    },
    setStage: (newStage) => {
      const { environment, scene, studio } = newStage;

      ambientLight.intensity = studio.ambient * 1.3;
      scene.add(
        ambientLight,
        lampLight,
        lampLight.target,
        skyLight,
        skyLight.target,
      );
      scene.traverse((object) => {
        if (
          object instanceof Mesh &&
          object.material instanceof MeshPhysicalMaterial &&
          (object.material.metalness > 0 || object.material.transmission > 0)
        ) {
          // Only what reflects needs it: the lights do the rest
          object.material.envMap = environment;
        }
      });
      renderer.toneMappingExposure = studio.exposure;
      passes = 0;
      stage = newStage;

      return Promise.resolve();
    },
    update: () => {
      passes = 0;
    },
  };
}

function createLight(): DirectionalLight {
  const light = new DirectionalLight();
  light.castShadow = true;
  light.shadow.bias = -0.0006;
  light.shadow.mapSize.setScalar(SHADOW_SIZE);
  light.shadow.normalBias = 0.02;
  Object.assign(light.shadow.camera, {
    bottom: -SHADOW_RADIUS,
    far: DISTANCE + 2 * SHADOW_RADIUS,
    left: -SHADOW_RADIUS,
    near: 10,
    right: SHADOW_RADIUS,
    top: SHADOW_RADIUS,
  });
  light.target.position.set(0, MIDDLE, 0);

  return light;
}

/** Numbers between 0 and 1 that are spread evenly, whatever their count. */
function getHalton(index: number, base: number): number {
  let fraction = 1;
  let result = 0;

  for (let rest = index; rest > 0; rest = Math.floor(rest / base)) {
    fraction /= base;
    result += fraction * (rest % base);
  }
  return result;
}
