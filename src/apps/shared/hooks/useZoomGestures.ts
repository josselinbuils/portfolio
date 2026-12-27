import { type RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { type Position } from '@/platform/interfaces/Position';

import { usePinch } from './usePinch';

type Zoom = {
  getScale: () => number;
  /** The point of the window stays where it is. */
  setScale: (scale: number, point: Position<number>) => void;
};

/** A notch of a wheel is a lot more than a step of a pinch. */
const DELTA_MAX = 30;

/** Zooms with a pinch, or with Ctrl and the wheel. Two fingers also scroll, whatever the tool. */
export function useZoomGestures(
  scrollerRef: RefObject<HTMLElement | null>,
  zoom: Zoom,
): void {
  const zoomRef = useDynamicRef(zoom);

  usePinch(scrollerRef, ({ factor, from, to }) => {
    scrollerRef.current!.scrollBy(from.x - to.x, from.y - to.y);
    zoom.setScale(zoom.getScale() * factor, to);
  });

  useEffect(() => {
    const scroller = scrollerRef.current;

    if (!scroller) {
      return;
    }
    const controller = new AbortController();

    scroller.addEventListener(
      'wheel',
      (event) => {
        if (event.ctrlKey || event.metaKey) {
          const delta = Math.min(Math.max(event.deltaY, -DELTA_MAX), DELTA_MAX);

          event.preventDefault();
          zoomRef.current.setScale(
            zoomRef.current.getScale() * Math.exp(-delta / 100),
            { x: event.clientX, y: event.clientY },
          );
        }
      },
      { passive: false, signal: controller.signal },
    );

    return () => controller.abort();
  }, [scrollerRef, zoomRef]);
}
