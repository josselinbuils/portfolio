export type Tick = { isLong: boolean; time: number };

/** In seconds: between two times written, then between two lines. */
const STEPS = [
  [1, 0.5],
  [2, 1],
  [5, 1],
  [10, 2],
  [15, 5],
  [30, 5],
  [60, 10],
  [300, 60],
  [600, 120],
];
/** In pixels, between two times written. */
const GAP_MIN = 100;

/** The lines of the ruler, as many as there is room for. */
export function getTicks(duration: number, pixelsPerSecond: number): Tick[] {
  const [long, short] =
    STEPS.find(([step]) => step * pixelsPerSecond >= GAP_MIN) ??
    STEPS[STEPS.length - 1];

  return Array.from(
    { length: Math.floor(duration / short) + 1 },
    (_, index) => {
      const time = index * short;
      return { isLong: time % long === 0, time };
    },
  );
}
