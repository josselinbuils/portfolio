import { type RaceView } from './RaceSession';

/** What the visitor has to see first. */
export function getMessage({ isWrongWay, time }: RaceView): string | undefined {
  if (time < 0) {
    return String(Math.ceil(-time));
  }
  if (time < 1) {
    return 'Go!';
  }
  return isWrongWay ? 'Wrong way' : undefined;
}
