import { type RefObject } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useEventListener } from '@/platform/hooks/useEventListener';

import { loadStoredImage, storeImage } from '../helpers/storedImage';

const QUIET_MS = 500;

let windowsCount = 0;

/**
 * Brings back the last image, then keeps the current one in the browser each
 * time it has been quiet for a moment. Returns what to call when it changes.
 */
export function useStoredImage(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  onLoad: (image: HTMLImageElement | undefined) => void,
): () => void {
  const isChangedRef = useRef(false);
  const isPressedRef = useRef(false);
  const onLoadRef = useDynamicRef(onLoad);
  const timeoutRef = useRef(0);

  const store = useCallback(() => {
    clearTimeout(timeoutRef.current);

    if (isChangedRef.current && canvasRef.current) {
      // A stroke that goes on changes the image until its end
      isChangedRef.current = isPressedRef.current;
      storeImage(canvasRef.current);
    }
  }, [canvasRef]);

  function storeOnceQuiet() {
    clearTimeout(timeoutRef.current);

    if (isChangedRef.current && !isPressedRef.current) {
      timeoutRef.current = window.setTimeout(store, QUIET_MS);
    }
  }

  function handlePointer({ buttons }: PointerEvent) {
    isPressedRef.current = buttons > 0;
    storeOnceQuiet();
  }

  useEventListener('pointercancel', handlePointer);
  useEventListener('pointerdown', handlePointer);
  useEventListener('pointerup', handlePointer);

  useEffect(() => {
    windowsCount++;

    if (windowsCount === 1) {
      void loadStoredImage().then((image) => onLoadRef.current(image));
    } else {
      // Another window has the image
      onLoadRef.current(undefined);
    }

    return () => {
      windowsCount--;
    };
  }, [onLoadRef]);

  useEffect(() => {
    document.addEventListener('visibilitychange', store);

    return () => document.removeEventListener('visibilitychange', store);
  }, [store]);

  // A layout effect is cleaned up while the canvas is still there
  useLayoutEffect(() => store, [store]);

  return () => {
    isChangedRef.current = true;
    storeOnceQuiet();
  };
}
