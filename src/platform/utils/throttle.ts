export function throttle<Args extends unknown[]>(
  func: (...args: Args) => unknown,
  delayMs: number,
): (...args: Args) => void {
  let lastCallTime = Date.now();
  let lastArgs: Args;
  let timeout: number | undefined;

  function call(): void {
    lastCallTime = Date.now();
    timeout = undefined;
    func(...lastArgs);
  }

  return (...args: Args): void => {
    const now = Date.now();

    lastArgs = args;

    if (timeout === undefined) {
      timeout = window.setTimeout(
        call,
        Math.max(lastCallTime + delayMs - now, 0),
      );
    }
  };
}
