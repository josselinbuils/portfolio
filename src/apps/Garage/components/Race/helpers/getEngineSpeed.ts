/** What the gears of the Mazda reach at its highest engine speed, in km/h. */
const GEARS = [52, 88, 126, 162, 190, 225];
const IDLE = 900;
const MAX = 7200;

/** In turns per minute, in the first gear that goes as fast, in m/s. */
export function getEngineSpeed(speed: number): number {
  const pace = speed * 3.6;
  const gear = GEARS.find((top) => pace < top) ?? GEARS.at(-1)!;

  return Math.max((MAX * pace) / gear, IDLE);
}
