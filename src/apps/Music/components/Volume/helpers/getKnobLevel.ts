/** Half of the turn, from the top to one of its ends. */
const MAX_ANGLE_DEG = 141;

/** Volume, from 0 to 100, for a point placed from the center of the knob. */
export function getKnobLevel(x: number, y: number): number {
  const angleDeg = (Math.atan2(x, -y) * 180) / Math.PI;
  const share = (angleDeg / MAX_ANGLE_DEG + 1) / 2;

  return Math.round(Math.min(Math.max(share, 0), 1) * 20) * 5;
}
