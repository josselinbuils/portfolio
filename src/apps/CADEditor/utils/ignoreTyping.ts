import { isTyping } from '@/platform/utils/isTyping';

/** Leaves the keys to the field being edited, if any. */
export function ignoreTyping(
  handler: () => unknown,
): (event: KeyboardEvent) => false | void {
  return (event) => {
    if (isTyping(event)) {
      return false;
    }
    handler();
  };
}
