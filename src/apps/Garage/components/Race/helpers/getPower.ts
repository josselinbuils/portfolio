import { type Figures, getDrag } from '../engine/figures';

/** Of the motor, as a part of what it can give: negative when it brakes. Speeds in m/s, and their gain in m/s². */
export function getPower(
  speed: number,
  gain: number,
  figures: Figures,
): number {
  const { mass, power } = figures;
  const force = mass * (gain + getDrag(figures, speed));

  return Math.min(Math.max((force * speed) / power, -1), 1);
}
