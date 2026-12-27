import { type Gesture } from '../types/ToolDescriptor';

/** Acts at once with the mouse. A finger has to be lifted first, since another one can follow it. */
export function actOnPress(
  event: PointerEvent,
  act: () => void,
): Gesture | undefined {
  if (event.pointerType !== 'mouse') {
    return { end: act };
  }
  act();
}
