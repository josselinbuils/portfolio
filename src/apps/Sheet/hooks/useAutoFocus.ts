import { type RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** Gives the keyboard to the first control of an element, unless it would open the one of a phone. */
export function useAutoFocus<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);

  useEffect(() => {
    if (!matchMedia('(pointer: coarse)').matches) {
      ref.current
        ?.querySelector<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select',
        )
        ?.focus();
    }
  }, []);

  return ref;
}
