import { type Camera, type Object3D } from 'three';
import {
  DataUtils,
  HalfFloatType,
  RenderTarget,
  type Scene,
} from 'three/webgpu';

import { createPathTracer } from '@/apps/CAD/components/RenderDialog/helpers/createPathTracer';
import { type Size } from '@/platform/interfaces/Size';

/** For the edges only. */
const UNLIT_SAMPLES = 16;

/** Takes pictures by following the light. */
export async function createStudio(samples: number) {
  let hasFailed = false;
  const { denoiser, renderer, tracer } = await createPathTracer(() => {
    hasFailed = true;
  });
  const backend = renderer.backend as unknown as { device: GPUDevice };
  // The page has nothing else to do
  tracer.targetFrameTime = 200;

  return {
    dispose: async () => {
      tracer.dispose();
      denoiser.dispose();
      await renderer.dispose();
    },
    /** The red, green, blue and alpha of each pixel, from the top, without any tone mapping. */
    readPixels: async (): Promise<Float32Array> => {
      const target = new RenderTarget(1, 1, { type: HalfFloatType });
      tracer.renderTo(target);
      const pixels = (await renderer.readRenderTargetPixelsAsync(
        target,
        0,
        0,
        target.width,
        target.height,
      )) as Uint16Array;
      target.dispose();

      return Float32Array.from(pixels, (value) =>
        DataUtils.fromHalfFloat(value),
      );
    },
    renderer,
    /** It stays in the canvas of the renderer. Without any light, there is no noise to clean. */
    takePicture: async (
      scene: Scene,
      camera: Camera & Object3D,
      { height, width }: Size,
    ): Promise<void> => {
      const isLit = scene.environment !== null;

      scene.updateMatrixWorld();
      tracer.maxSamples = isLit ? samples : UNLIT_SAMPLES;
      tracer.setDenoiser(isLit ? denoiser : null);
      renderer.setSize(width, height, false);
      await tracer.setScene(scene, camera);

      do {
        await new Promise(requestAnimationFrame);

        if (hasFailed) {
          throw new Error('The graphics card gave up.');
        }
        tracer.renderSample();
        // The graphics card would get work faster than it does it
        await backend.device.queue.onSubmittedWorkDone();
      } while (!tracer.complete);
    },
  };
}
