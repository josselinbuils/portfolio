import { type Figures, getDrag, getPush, GRAVITY } from './figures';
import { type Point } from './Track';

/** From 0 to 1, and from -1 on the left to 1 on the right for the steering. */
export type Controls = { brake: number; gas: number; steer: number };

export type Motion = Point & {
  /** The angle of the nose, which looks towards z without any. */
  heading: number;
  /** Negative in reverse, in m/s. */
  speed: number;
  /** Follows the controls, as hands do. */
  steer: number;
  /** In radians per second, to the right. */
  turnRate: number;
};

/** The shortest turn, in metres. */
const MIN_RADIUS = 7;
const REVERSE_SPEED = 4;
/** Of the speed, in m/s², when the tyres are at their limit. */
const SCRUB = 1.2;
const GRASS = { drag: 2.2, grip: 0.55 };
/** Per second. */
const STEERING_SPEED = { back: 7, out: 3.6 };

/** Moves a vehicle for a short time, in seconds. */
export function drive(
  motion: Motion,
  controls: Controls,
  figures: Figures,
  isOnGrass: boolean,
  time: number,
): void {
  const { brake, gas } = controls;
  const force = getForce(figures, isOnGrass);
  const pace = Math.abs(motion.speed);
  const gap = controls.steer - motion.steer;
  const isGoingBack = gap * motion.steer < 0;

  motion.steer +=
    Math.sign(gap) *
    Math.min(
      Math.abs(gap),
      (isGoingBack ? STEERING_SPEED.back : STEERING_SPEED.out) * time,
    );

  const curvature =
    motion.steer * Math.min(1 / MIN_RADIUS, force / Math.max(pace ** 2, 1));
  motion.turnRate = curvature * motion.speed;

  /** From 0 to 1, what the tyres already do to turn. */
  const load = Math.min(Math.abs(motion.turnRate * motion.speed) / force, 1);
  // Never nothing, to be able to slow down in the middle of a turn
  const spareForce = force * Math.max(Math.sqrt(1 - load ** 2), 0.35);

  if (motion.speed <= 0.5 && brake > 0 && gas === 0) {
    motion.speed = Math.max(motion.speed - 3 * time, -REVERSE_SPEED);
  } else {
    const push = gas * Math.min(getPush(figures, pace), spareForce);
    const slowing =
      getDrag(figures, pace) +
      SCRUB * load ** 2 +
      (isOnGrass ? GRASS.drag : 0) +
      brake * spareForce;
    const speed = motion.speed + push * time;

    motion.speed =
      Math.sign(speed) * Math.max(Math.abs(speed) - slowing * time, 0);
  }
  motion.heading -= motion.turnRate * time;
  motion.x += Math.sin(motion.heading) * motion.speed * time;
  motion.z += Math.cos(motion.heading) * motion.speed * time;
}

/** What the tyres give at most, in m/s². */
export function getForce({ grip }: Figures, isOnGrass: boolean): number {
  return grip * GRAVITY * (isOnGrass ? GRASS.grip : 1);
}
