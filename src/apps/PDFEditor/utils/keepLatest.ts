/**
 * Runs the calls one after the other, only the last of the ones made during
 * another one being kept. The promise is resolved once nothing is left to do.
 */
export function keepLatest<Args extends unknown[]>(
  run: (...args: Args) => Promise<unknown>,
): (...args: Args) => Promise<void> {
  let current: Promise<void> | undefined;
  let next: Args | undefined;

  async function runAll(): Promise<void> {
    try {
      while (next) {
        const args = next;
        next = undefined;
        await run(...args);
      }
    } finally {
      current = undefined;
    }
  }

  return async (...args) => {
    next = args;
    current ??= runAll();
    return current;
  };
}
