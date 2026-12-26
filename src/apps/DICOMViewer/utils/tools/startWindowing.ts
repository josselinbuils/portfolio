import { type Viewport } from '../../models/Viewport';

const WINDOWING_SENSIBILITY = 0.005; // Per pixel, relative to the width
const WINDOW_WIDTH_MAX = 2 ** 16; // All the values of 16 bits
const WINDOW_WIDTH_MIN = 2; // Black and white

export function startWindowing(
  viewport: Pick<Viewport, 'windowCenter' | 'windowWidth'>,
  downEvent: MouseEvent,
): (moveEvent: MouseEvent) => void {
  const { windowCenter, windowWidth } = viewport;

  return (moveEvent: MouseEvent) => {
    const deltaX =
      (moveEvent.clientX - downEvent.clientX) * WINDOWING_SENSIBILITY;
    const deltaY =
      (moveEvent.clientY - downEvent.clientY) * WINDOWING_SENSIBILITY;

    viewport.windowWidth = Math.round(
      Math.min(
        Math.max(windowWidth * Math.exp(deltaX), WINDOW_WIDTH_MIN),
        WINDOW_WIDTH_MAX,
      ),
    );
    viewport.windowCenter = windowCenter - deltaY * windowWidth;
  };
}
