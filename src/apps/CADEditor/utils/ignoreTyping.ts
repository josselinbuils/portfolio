/** Leaves the keys to the field being edited, if any. */
export function ignoreTyping(
  handler: () => unknown,
): (event: KeyboardEvent) => false | void {
  return ({ target }) => {
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement
    ) {
      return false;
    }
    handler();
  };
}
