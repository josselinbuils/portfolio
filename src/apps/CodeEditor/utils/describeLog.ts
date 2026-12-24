/**
 * Logged value that can be sent by a worker: a string, an expression to
 * highlight, a plain text, or a list of them.
 */
export type LogValue =
  LogValue[] | string | { code: string } | { text: string };

// Both functions are also sent as text to the worker running the user's code,
// so they can only use the globals of a worker.

/** @returns The lines to display, nothing if there is no error. */
export function describeError(error: unknown): string | undefined {
  if (error instanceof Error) {
    const position = error.stack?.match(/<anonymous>:(\d+:\d+)/);
    return `${error.message}${position ? `\n    at ${position[1]}` : ''}`;
  }
  if (error) {
    return typeof error === 'object'
      ? JSON.stringify(error)
      : // oxlint-disable-next-line typescript/no-base-to-string -- primitives only
        String(error);
  }
}

export function describeValue(value: unknown): LogValue {
  const replaceLineBreaks = (text: string) => text.replace(/\n|\\n/g, '↵');

  if (typeof value === 'string') {
    return value;
  }
  if (value !== Object(value)) {
    return { code: String(value) };
  }
  if (Array.isArray(value)) {
    return value.map((item) => {
      const description = describeValue(item);

      return typeof description === 'object' && 'text' in description
        ? { text: replaceLineBreaks(description.text) }
        : description;
    });
  }
  const text = String(value);

  return {
    text:
      text === '[object Object]'
        ? replaceLineBreaks(JSON.stringify(value))
        : text.replace(/^\[object ([^\]]+)]$/, '$1'),
  };
}
