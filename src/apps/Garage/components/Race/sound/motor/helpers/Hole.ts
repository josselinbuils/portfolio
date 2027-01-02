/** Of the gas in a hole, compared to the one of a wave of 1 bar. */
export const JET = 1.5;
/** Compared to what goes through at the speed of sound. */
const MAX_SPEED = 0.48;

/**
 * What the gas goes through, from one pressure to another one. Its figures are
 * given and read as fields: as arguments, they would fill the memory.
 */
export class Hole {
  /** In bar. */
  from = 1;
  /** Of the pipes on its sides, 1 for a single one. */
  impedance = 1;
  /** Compared to the area of the pipe. */
  size = 0;
  /** In bar. */
  to = 1;
  /** What goes in the pipe, in bar. Negative when it comes back. */
  wave = 0;

  letThrough(): void {
    const { from, impedance, size, to } = this;
    const highest = Math.max(from, to);
    const ease = size ** 2 * highest * impedance;
    const wave = Math.min(
      (Math.sqrt(ease ** 2 + 4 * ease * Math.abs(from - to)) - ease) /
        2 /
        impedance,
      MAX_SPEED * size * highest,
    );

    this.wave = from < to ? -wave : wave;
  }
}
