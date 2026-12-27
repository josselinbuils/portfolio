import { type RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { isTyping } from '@/platform/utils/isTyping';

import { MIDDLE_BUTTON } from '../constants';
import { type Pinch, trackPointers } from '../helpers/trackPointers';
import { type Gesture } from '../types/ToolDescriptor';

/** Follows the pointers pressed in the viewport, even once they are out of it. */
export function usePointers(
  viewportRef: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  handlers: {
    onPinch: (pinch: Pinch) => void;
    onStart: (event: PointerEvent) => Gesture | undefined;
    startsAtOnce: (event: PointerEvent) => boolean;
  },
): void {
  const handlersRef = useDynamicRef(handlers);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const viewport = viewportRef.current!;
    const controller = new AbortController();
    const { signal } = controller;
    const { cancel, down, move, up } = trackPointers({
      onPinch: (pinch) => handlersRef.current.onPinch(pinch),
      onStart: (event) => handlersRef.current.onStart(event),
      startsAtOnce: (event) => handlersRef.current.startsAtOnce(event),
    });

    viewport.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button === MIDDLE_BUTTON) {
          return;
        }
        const popover =
          viewport.parentElement!.querySelector<HTMLElement>(':popover-open');

        // The browser would only close it with a tap, once lifted
        if (popover) {
          popover.hidePopover();
          return;
        }
        const isOnImage =
          canvas.parentElement!.contains(event.target as Node) &&
          !isTyping(event);

        if (isOnImage && event.pointerType !== 'mouse') {
          // The outline of the selection can go away while it is touched
          canvas.setPointerCapture(event.pointerId);
        }
        down(event, isOnImage);
      },
      { signal },
    );
    // Neither the browser nor the mouse events that it would send follow the fingers
    viewport.addEventListener(
      'touchstart',
      (event) => {
        if (!isTyping(event)) {
          event.preventDefault();
        }
      },
      { passive: false, signal },
    );
    window.addEventListener('pointercancel', cancel, { signal });
    window.addEventListener('pointermove', move, { signal });
    window.addEventListener('pointerup', up, { signal });

    return () => controller.abort();
  }, [canvasRef, handlersRef, viewportRef]);
}
