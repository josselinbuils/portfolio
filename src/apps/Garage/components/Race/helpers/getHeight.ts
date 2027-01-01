import { MathUtils } from 'three';

/** Of the ground, in metres: waves along the track, hills around it. */
export function getHeight(x: number, z: number): number {
  const waves =
    3.4 * Math.sin(x / 74 + 0.6) * Math.cos(z / 88) +
    2.2 * Math.sin((x + z) / 62);
  const remoteness = Math.hypot((x + 50) / 290, (z - 125) / 230);
  const hills =
    (46 + 20 * Math.sin(x / 120) + 16 * Math.sin(z / 95 + x / 210)) *
    MathUtils.smoothstep(remoteness, 1, 2.6);

  return waves + hills;
}
