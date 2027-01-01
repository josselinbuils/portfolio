import { createPathTracer } from './createPathTracer';
import { type Engine, PICTURE_SIZE } from './Engine';

/** Of the time to draw a frame, in milliseconds: the page stays usable meanwhile. */
const FRAME_MS = 40;
const SAMPLES = 120;
/** Of the work, before the noise is removed. */
const TRACING_SHARE = 0.9;

/**
 * Follows the light from the camera to the lamps, on the graphics card, which
 * may give up in the middle.
 */
export async function createTracer(onFail: () => void): Promise<Engine> {
  const { denoiser, renderer, tracer } = await createPathTracer(onFail);
  let progress = 0;

  renderer.setSize(PICTURE_SIZE.width, PICTURE_SIZE.height, false);
  tracer.maxSamples = SAMPLES;
  tracer.targetFrameTime = FRAME_MS;
  tracer.addEventListener('progress', (event) => {
    progress =
      event.stage === 'denoising'
        ? TRACING_SHARE + (1 - TRACING_SHARE) * (event.progress ?? 0)
        : event.stage === 'rendering'
          ? TRACING_SHARE * (event.progress ?? 0)
          : 0;
  });
  // The picture keeps its noise
  denoiser.addEventListener('error', () => tracer.setDenoiser(null));

  return {
    canvas: renderer.domElement,
    dispose: () => {
      tracer.dispose();
      denoiser.dispose();
      void renderer.dispose();
    },
    drawFrame: () => {
      tracer.renderSample();
      return tracer.complete ? 1 : Math.min(progress, 0.99);
    },
    setStage: async ({ camera, environment, scene, studio }) => {
      scene.environment = environment;
      renderer.toneMappingExposure = studio.exposure;
      await tracer.setScene(scene, camera);
    },
    update: () => {
      progress = 0;
      tracer.updateTransforms();
      tracer.updateCamera();
    },
  };
}
