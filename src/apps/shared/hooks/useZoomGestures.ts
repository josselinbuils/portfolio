import { type RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';

/** In the window. */
type Point = { x: number; y: number };

type Zoom = {
  getScale: () => number;
  /** The point stays where it is. */
  setScale: (scale: number, point: Point) => void;
};

/** A notch of a wheel is a lot more than a step of a pinch. */
const DELTA_MAX = 30;

/** Of Safari, for the pinch of a trackpad. */
type GestureEvent = MouseEvent & { scale: number };

/** Zooms with a pinch, or with Ctrl and the wheel. Two fingers also scroll, whatever the tool. */
export function useZoomGestures(
  scrollerRef: RefObject<HTMLElement | null>,
  zoom: Zoom,
): void {
  const zoomRef = useDynamicRef(zoom);

  useEffect(() => {
    const scroller = scrollerRef.current;

    if (!scroller) {
      return;
    }
    const controller = new AbortController();
    const options = { passive: false, signal: controller.signal };
    let lastTouch: undefined | { center: Point; distance: number };
    let startScale = 1;

    scroller.addEventListener(
      'wheel',
      (event) => {
        if (event.ctrlKey || event.metaKey) {
          const delta = Math.min(Math.max(event.deltaY, -DELTA_MAX), DELTA_MAX);

          event.preventDefault();
          zoomRef.current.setScale(
            zoomRef.current.getScale() * Math.exp(-delta / 100),
            {
              x: event.clientX,
              y: event.clientY,
            },
          );
        }
      },
      options,
    );

    scroller.addEventListener(
      'touchstart',
      (event) => {
        if (event.touches.length === 2) {
          event.preventDefault();
          lastTouch = readTouches(event.touches);
        }
      },
      options,
    );
    scroller.addEventListener(
      'touchmove',
      (event) => {
        if (event.touches.length !== 2 || !lastTouch) {
          return;
        }
        const touch = readTouches(event.touches);

        if (event.cancelable) {
          event.preventDefault();
        }
        scroller.scrollBy(
          lastTouch.center.x - touch.center.x,
          lastTouch.center.y - touch.center.y,
        );
        zoomRef.current.setScale(
          (zoomRef.current.getScale() * touch.distance) / lastTouch.distance,
          touch.center,
        );
        lastTouch = touch;
      },
      options,
    );
    scroller.addEventListener(
      'touchend',
      () => {
        lastTouch = undefined;
      },
      options,
    );

    scroller.addEventListener(
      'gesturestart',
      (event) => {
        event.preventDefault();
        startScale = zoomRef.current.getScale();
      },
      options,
    );
    scroller.addEventListener(
      'gesturechange',
      (event) => {
        const { clientX, clientY, scale } = event as GestureEvent;

        event.preventDefault();

        // The touches already do it on a phone
        if (!lastTouch) {
          zoomRef.current.setScale(startScale * scale, {
            x: clientX,
            y: clientY,
          });
        }
      },
      options,
    );

    return () => controller.abort();
  }, [scrollerRef, zoomRef]);
}

function readTouches([first, second]: TouchList): {
  center: Point;
  distance: number;
} {
  return {
    center: {
      x: (first.clientX + second.clientX) / 2,
      y: (first.clientY + second.clientY) / 2,
    },
    distance: Math.max(
      Math.hypot(
        first.clientX - second.clientX,
        first.clientY - second.clientY,
      ),
      1,
    ),
  };
}
