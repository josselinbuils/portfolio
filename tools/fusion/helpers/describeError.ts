/** The kernel throws objects without any message. */
export function describeError(error: unknown): string {
  return error instanceof Error && error.message !== ''
    ? error.message
    : `the kernel failed (${String(error)})`;
}
