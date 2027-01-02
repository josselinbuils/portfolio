import { type Drivetrain } from './drivetrains';

/** What makes a vehicle faster than another one, in metres, kilograms and seconds. */
export type Figures = {
  /** Of the air, in newtons for a speed of one. */
  drag: number;
  drivetrain: Drivetrain;
  /** Compared to its weight. */
  grip: number;
  /** In m/s², before its power limits it. */
  launch: number;
  length: number;
  /** With its driver. */
  mass: number;
  /** At the wheels, in watts. */
  power: number;
  topSpeed: number;
  width: number;
};

export const GRAVITY = 9.81;
/** Of the tyres, compared to the weight. */
const ROLLING = 0.015;

/** How much the air and the tyres slow it down, in m/s². */
export function getDrag({ drag, mass }: Figures, speed: number): number {
  return (drag * speed ** 2) / mass + ROLLING * GRAVITY;
}

/** What the motor gives at most, in m/s². */
export function getPush(
  { launch, mass, power, topSpeed }: Figures,
  speed: number,
): number {
  return speed < topSpeed
    ? Math.min(launch, power / mass / Math.max(speed, 1))
    : 0;
}
