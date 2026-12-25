export type DepthMap = {
  data: Float32Array; // the higher, the closer
  height: number;
  width: number;
};

const INPUT_SIZE = 518; // longest side
const PATCH_SIZE = 14;

/** Returns the size at which the model wants an image. */
export function getDepthSize(
  width: number,
  height: number,
): { height: number; width: number } {
  const scale = INPUT_SIZE / Math.max(height, width);

  return { height: toPatches(height * scale), width: toPatches(width * scale) };
}

function toPatches(size: number): number {
  return Math.max(1, Math.round(size / PATCH_SIZE)) * PATCH_SIZE;
}
