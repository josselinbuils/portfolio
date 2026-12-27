import { type RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

import { type Viewport } from '../../../models/Viewport';
import { zoomImage } from '../helpers/zoomImage';

/** Of Safari, for the pinch of a touchpad. */
type GestureEvent = MouseEvent & { scale: number };

type Pinch = { center: number[]; distance: number };

/** Two fingers zoom around their middle, and move the image with it. */
export function usePinch(
  elementRef: RefObject<HTMLElement | null>,
  viewport: Viewport,
): void {
  useEffect(() => {
    const element = elementRef.current as HTMLElement;
    const controller = new AbortController();
    const options = { passive: false, signal: controller.signal };
    let lastPinch: Pinch | undefined;
    let lastScale = 1;

    const zoom = (factor: number, from: number[], to?: number[]) => {
      const { left, top } = element.getBoundingClientRect();
      const [start, end] = [from, to ?? from].map(([x, y]) => [
        x - left,
        y - top,
      ]);
      zoomImage(viewport, factor, start, end);
    };

    const updatePinch = (event: TouchEvent) => {
      lastPinch = readPinch(event.touches);

      // Neither a click nor a slider for the second finger
      if (lastPinch && event.type === 'touchstart') {
        event.preventDefault();
      }
    };
    element.addEventListener('touchstart', updatePinch, options);
    element.addEventListener('touchend', updatePinch, options);
    element.addEventListener('touchcancel', updatePinch, options);

    element.addEventListener(
      'touchmove',
      ({ touches }) => {
        const pinch = readPinch(touches);

        if (lastPinch && pinch) {
          zoom(
            pinch.distance / lastPinch.distance,
            lastPinch.center,
            pinch.center,
          );
          lastPinch = pinch;
        }
      },
      options,
    );

    element.addEventListener(
      'gesturestart',
      (event) => {
        event.preventDefault();
        lastScale = 1;
      },
      options,
    );
    element.addEventListener(
      'gesturechange',
      (event) => {
        const { clientX, clientY, scale } = event as GestureEvent;

        event.preventDefault();

        // The touches already do it on a phone
        if (!lastPinch) {
          zoom(scale / lastScale, [clientX, clientY]);
        }
        lastScale = scale;
      },
      options,
    );

    return () => controller.abort();
  }, [elementRef, viewport]);
}

function readPinch([first, second]: TouchList): Pinch | undefined {
  // oxlint-disable-next-line typescript/no-unnecessary-condition
  if (second === undefined) {
    return undefined;
  }
  const { clientX: x1, clientY: y1 } = first;
  const { clientX: x2, clientY: y2 } = second;

  return {
    center: [(x1 + x2) / 2, (y1 + y2) / 2],
    distance: Math.max(Math.hypot(x1 - x2, y1 - y2), 1),
  };
}
