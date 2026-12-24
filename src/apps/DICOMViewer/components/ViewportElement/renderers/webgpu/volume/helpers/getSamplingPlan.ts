/** Beyond, a slow GPU would freeze the page, or be reset by the system. */
const BAND_BUDGET_MS = 24;
const IMAGE_BUDGET_MS = 10_000;
const MIN_SAMPLES = 48;
const MIN_SCALE = 0.5;

export type SamplingPlan = {
  /** Horizontal parts of a sample, drawn one after another. */
  bands: number;
  samples: number;
  /** Size of the samples relative to the image. */
  scale: number;
};

/**
 * Quality that the GPU can reach in a reasonable time, from the time it takes for
 * a sample at full size.
 */
export function getSamplingPlan(
  sampleTimeMs: number,
  maxSamples: number,
): SamplingPlan {
  const minSamples = Math.min(MIN_SAMPLES, maxSamples);
  const maxSampleTime = IMAGE_BUDGET_MS / minSamples;
  const scale = Math.max(
    MIN_SCALE,
    Math.min(1, Math.sqrt(maxSampleTime / sampleTimeMs)),
  );
  const scaledTime = sampleTimeMs * scale ** 2;

  return {
    bands: Math.max(1, Math.ceil(scaledTime / BAND_BUDGET_MS)),
    samples: Math.max(
      minSamples,
      Math.min(maxSamples, Math.floor(IMAGE_BUDGET_MS / scaledTime)),
    ),
    scale,
  };
}
