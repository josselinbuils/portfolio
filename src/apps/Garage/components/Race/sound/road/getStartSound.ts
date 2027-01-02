import { getGain, type Shot } from './sounds';

const LEVEL = -6;

/** What to play when the time of the race changes: three short tones, then a longer one. Before the first picture, it is -Infinity. */
export function getStartSound(
  lastTime: number,
  time: number,
): Shot | undefined {
  const count = getCount(time);

  if (count === getCount(lastTime)) {
    return undefined;
  }
  const name = count > 0 ? 'ready' : 'go';

  return { cutoff: 20_000, gain: getGain(name, LEVEL), name, rate: 1 };
}

/** As it is written on the screen. */
function getCount(time: number): number {
  return Math.max(Math.ceil(-time), 0);
}
