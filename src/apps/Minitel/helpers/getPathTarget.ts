/** What an address opens in its app, empty if there is nothing. */
export function getPathTarget(path: string): string {
  const target = /#(.*)/.exec(path)?.[1] ?? '';

  try {
    return decodeURIComponent(target).trim();
  } catch {
    return target; // Typed by hand, with a % that encodes nothing
  }
}
