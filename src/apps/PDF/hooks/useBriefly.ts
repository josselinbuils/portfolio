import { useEffect, useState } from 'preact/hooks';

/** The object, for some time after it changes. */
export function useBriefly<Item extends object>(
  item: Item | undefined,
  duration: number,
): Item | undefined {
  const [lastItem, setLastItem] = useState<Item>();

  useEffect(() => {
    if (item) {
      const timeout = setTimeout(() => setLastItem(item), duration);
      return () => clearTimeout(timeout);
    }
  }, [duration, item]);

  return item === lastItem ? undefined : item;
}
