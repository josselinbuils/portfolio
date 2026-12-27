import { type RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { type Position } from '@/platform/interfaces/Position';

/** Since the last one, in the window. */
export type PinchStep = {
  factor: number;
  from: Position<number>;
  to: Position<number>;
};

/** Of Safari, for the pinch of a touchpad. */
type GestureEvent = MouseEvent & { scale: number };

/** Follows two fingers on the screen, and the pinch of a touchpad in Safari. */
export function usePinch(
  elementRef: RefObject<HTMLElement | null>,
  onPinch: (step: PinchStep) => void,
): void {
  const onPinchRef = useDynamicRef(onPinch);

  useEffect(() => {
    const element = elementRef.current;

    if (!element) {
      return;
    }
    const controller = new AbortController();
    const options = { passive: false, signal: controller.signal };
    let lastTouches: ReturnType<typeof readTouches>;
    let lastScale = 1;

    const updateTouches = (event: TouchEvent) => {
      lastTouches = readTouches(event.touches);

      // Neither a click nor a slider for the second finger
      if (lastTouches && event.type === 'touchstart') {
        event.preventDefault();
      }
    };
    element.addEventListener('touchstart', updateTouches, options);
    element.addEventListener('touchend', updateTouches, options);
    element.addEventListener('touchcancel', updateTouches, options);

    element.addEventListener(
      'touchmove',
      (event) => {
        const touches = readTouches(event.touches);

        if (!lastTouches || !touches) {
          return;
        }
        if (event.cancelable) {
          event.preventDefault();
        }
        onPinchRef.current({
          factor: touches.distance / lastTouches.distance,
          from: lastTouches.center,
          to: touches.center,
        });
        lastTouches = touches;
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
        if (!lastTouches) {
          const center = { x: clientX, y: clientY };

          onPinchRef.current({
            factor: scale / lastScale,
            from: center,
            to: center,
          });
        }
        lastScale = scale;
      },
      options,
    );

    return () => controller.abort();
  }, [elementRef, onPinchRef]);
}

function readTouches([first, second]: TouchList) {
  // oxlint-disable-next-line typescript/no-unnecessary-condition
  if (second === undefined) {
    return undefined;
  }
  const { clientX: x1, clientY: y1 } = first;
  const { clientX: x2, clientY: y2 } = second;

  return {
    center: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 },
    distance: Math.max(Math.hypot(x1 - x2, y1 - y2), 1),
  };
}
