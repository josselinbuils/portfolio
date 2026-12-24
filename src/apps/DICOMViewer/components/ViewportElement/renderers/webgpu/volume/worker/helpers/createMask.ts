export function createMask(
  length: number,
  isInMask: (voxel: number) => boolean,
): Uint8Array {
  const mask = new Uint8Array(length);

  for (let i = 0; i < length; i++) {
    if (isInMask(i)) {
      mask[i] = 1;
    }
  }
  return mask;
}
