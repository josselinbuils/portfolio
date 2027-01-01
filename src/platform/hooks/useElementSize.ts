import { type RefObject } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';

export function useElementSize(
  elementRef: RefObject<HTMLElement | null>,
): number[] {
  const [size, setSize] = useState([0, 0]);

  useLayoutEffect(() => {
    if (elementRef.current === null) {
      return;
    }
    const observer = new ResizeObserver(() => {
      // Unlike its rectangle on the screen, does not depend on the transforms
      if (elementRef.current) {
        const { offsetHeight, offsetWidth } = elementRef.current;
        setSize([offsetWidth, offsetHeight]);
      }
    });
    observer.observe(elementRef.current);

    return () => observer.disconnect();
  }, [elementRef]);

  return size;
}
