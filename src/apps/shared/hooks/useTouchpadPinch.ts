import { type RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { type Position } from '@/platform/interfaces/Position';

type GestureEvent = MouseEvent & { scale: number };

/** Follows the pinch of a touchpad in Safari. The other browsers give a wheel with Ctrl for it. */
export function useTouchpadPinch(
  elementRef: RefObject<HTMLElement | null>,
  onPinch: (factor: number, center: Position<number>) => void,
): void {
  const onPinchRef = useDynamicRef(onPinch);

  useEffect(() => {
    const element = elementRef.current;

    if (!element) {
      return;
    }
    const controller = new AbortController();
    const options = { passive: false, signal: controller.signal };
    let hasTouches = false;
    let lastScale = 1;

    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) {
      element.addEventListener(
        type,
        ({ touches }) => {
          hasTouches = touches.length > 0;
        },
        { capture: true, passive: true, signal: controller.signal },
      );
    }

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

        // Phones also send it for two fingers on the screen
        if (!hasTouches) {
          onPinchRef.current(scale / lastScale, { x: clientX, y: clientY });
        }
        lastScale = scale;
      },
      options,
    );

    return () => controller.abort();
  }, [elementRef, onPinchRef]);
}
