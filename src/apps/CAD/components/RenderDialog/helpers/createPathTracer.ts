import { initUNetFromURL } from 'oidn-webgpu';
import { OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';
import { NeutralToneMapping, WebGPURenderer } from 'three/webgpu';

import denoiserUrl from './denoiser.bin?url';

/** Needs a graphics card, that may give up in the middle. */
export async function createPathTracer(onFail: () => void) {
  // The renderer would otherwise do without it, unlike the tracer
  const adapter =
    'gpu' in navigator ? await navigator.gpu.requestAdapter() : null;

  if (adapter === null) {
    throw new Error('This browser has no WebGPU.');
  }
  const { maxBufferSize, maxStorageBufferBindingSize } = adapter.limits;
  const renderer = new WebGPURenderer({
    alpha: true,
    // The default ones are too low for the big models
    requiredLimits: { maxBufferSize, maxStorageBufferBindingSize },
  });
  renderer.onDeviceLost = onFail;
  renderer.onError = onFail;
  await renderer.init();
  renderer.toneMapping = NeutralToneMapping;

  const denoiser = new OIDNDenoiser({
    auxWeightsUrl: denoiserUrl,
    initUNetFromURL,
  });
  const tracer = new WebGPUPathTracer(renderer);

  tracer.filterGlossyFactor = 0.5;
  tracer.maxBounces = 8;
  tracer.setDenoiser(denoiser);

  return { denoiser, renderer, tracer };
}
