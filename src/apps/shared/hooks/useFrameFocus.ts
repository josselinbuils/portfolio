import { type RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** Gives the keys to the frame of a window as long as this one is active. */
export function useFrameFocus(
  active: boolean,
): RefObject<HTMLIFrameElement | null> {
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    const windowElement = frame?.closest('dialog');

    if (active && frame && windowElement) {
      const focusFrame = () => frame.focus();

      focusFrame();
      // The window takes the focus itself at the end of some animations
      windowElement.addEventListener('focus', focusFrame);

      return () => windowElement.removeEventListener('focus', focusFrame);
    }
  }, [active]);

  return frameRef;
}
