import { useEffect } from 'preact/hooks';

import { getKeyFromEvent, normaliseKeys } from '../utils/keys';
import { useEventListener } from './useEventListener';

const priorities = [] as number[];

/**
 * Allows listening keyboard events.
 */
export function useKeyMap(
  // A handler can return false to keep the default behaviour of the event. The
  // one of * takes the keys that no other handler has.
  keyMap: Record<string, (event: KeyboardEvent) => unknown>,
  active = true,
  priority = 1,
): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    priorities.push(priority);

    return () => {
      priorities.splice(priorities.indexOf(priority), 1);
    };
  }, [active, priority]);

  useEventListener(
    'keydown',
    (event) => {
      if (Math.max(...priorities) > priority) {
        return;
      }

      const eventKeyStr = getKeyFromEvent(event);

      const keyStr =
        Object.keys(keyMap).find((keys) =>
          normaliseKeys(keys).split(',').includes(eventKeyStr),
        ) ?? '*';

      if (Object.hasOwn(keyMap, keyStr) && keyMap[keyStr](event) !== false) {
        event.preventDefault();
      }
    },
    active,
  );
}
