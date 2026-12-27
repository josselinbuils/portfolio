/** Of a symmetric matrix of size 3, in ascending order. */
export function getEigenvalues(
  xx: number,
  yy: number,
  zz: number,
  xy: number,
  xz: number,
  yz: number,
): [number, number, number] {
  const mean = (xx + yy + zz) / 3;
  const [x, y, z] = [xx - mean, yy - mean, zz - mean];
  const mixed = xy ** 2 + xz ** 2 + yz ** 2;
  const p = Math.sqrt((x ** 2 + y ** 2 + z ** 2 + 2 * mixed) / 6);

  if (p === 0) {
    return [mean, mean, mean];
  }

  const determinant =
    x * (y * z - yz ** 2) - xy * (xy * z - yz * xz) + xz * (xy * yz - y * xz);
  const ratio = Math.max(-1, Math.min(1, determinant / (2 * p ** 3)));
  const angle = Math.acos(ratio) / 3;
  const max = mean + 2 * p * Math.cos(angle);
  const min = mean + 2 * p * Math.cos(angle + (2 * Math.PI) / 3);

  return [min, 3 * mean - max - min, max];
}
