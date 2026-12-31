import { isTouch } from '../../../utils/isTouch';

const TOUCH_RATIO = 2;

/** Distance in pixels around the pointer, larger for a finger as it hides what it touches. */
export function getTolerance(event: MouseEvent, distance: number): number {
  return isTouch(event) ? TOUCH_RATIO * distance : distance;
}
