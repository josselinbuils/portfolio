import { type Shock } from '../../engine/Game';
import { type Listener } from './roadSounds';
import { getGain, type Shot, type ShotName } from './sounds';

/** Under the sound heard from outside: a level in dB, and a cutoff in Hz. */
const PLACES: Record<Listener, [level: number, cutoff: number]> = {
  cabin: [-8, 1800],
  helmet: [-6, 6000],
  outside: [-4, 20_000],
};

/** In dB, when it is at 6 m/s. */
const PARTS: Record<Shock['with'], [ShotName, number][]> = {
  barrier: [
    ['rail', 0],
    ['body', -5],
  ],
  vehicle: [
    ['body', 0],
    ['crush', -4],
  ],
};

/** What to play at once for a shock. The variation goes from -1 to 1, for two shocks not to be the same. */
export function getShockSounds(
  shock: Shock,
  listener: Listener,
  variation: number,
): Shot[] {
  const strength = Math.min(Math.abs(shock.speed || 0) / 6, 1.5);
  const [level, cutoff] = PLACES[listener];

  return PARTS[shock.with].map(([name, partLevel]) => ({
    cutoff: Math.min(cutoff, 1200 + 9000 * strength),
    gain: strength * getGain(name, level + partLevel),
    name,
    rate: 0.95 - 0.1 * strength + 0.06 * variation,
  }));
}
