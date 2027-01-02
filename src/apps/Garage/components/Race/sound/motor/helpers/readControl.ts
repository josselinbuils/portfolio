import { type MotorControls } from '../EngineVoice';
import { FAINT } from './FAINT';

/** The speed is in turns per minute, above what any motor reaches. */
const RANGES = {
  load: { max: 1, min: -1 },
  speed: { max: 15_000, min: 0 },
};

/**
 * A control within its range. When it is not a number, which would silence the
 * motor for ever, its last value is kept.
 */
export function readControl(
  controls: MotorControls,
  name: keyof typeof RANGES,
  lastValue: number,
): number {
  const { max, min } = RANGES[name];
  const value = controls[name];

  return Number.isFinite(value)
    ? Math.max(min, Math.min(value, max)) + FAINT
    : lastValue;
}
