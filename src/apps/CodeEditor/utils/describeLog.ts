/**
 * Logged value that can be sent by a worker: a string, an expression to
 * highlight, a plain text, or a list of them.
 */
export type LogValue =
  LogValue[] | string | { code: string } | { text: string };

/**
 * Also sent as text to the worker running the user's code, so it can only use
 * the globals of a worker.
 */
export function createLogDescriber() {
  const replaceLineBreaks = (text: string) => text.replace(/\n|\\n/g, '↵');

  /** @returns The lines to display, with the position of the first error. */
  function describeError(...values: unknown[]): string {
    const message = values
      .map((value) => {
        if (value instanceof Error) {
          return value.message;
        }
        return typeof value === 'object'
          ? stringify(value)
          : // oxlint-disable-next-line typescript/no-base-to-string -- no object
            String(value);
      })
      .join(' ');
    const position = values
      .find((value) => value instanceof Error)
      ?.stack?.match(/<anonymous>:(\d+:\d+)/);

    return `${message}${position ? `\n    at ${position[1]}` : ''}`;
  }

  function describeValue(value: unknown, parents: unknown[] = []): LogValue {
    if (typeof value === 'string') {
      return value;
    }
    if (value !== Object(value)) {
      return { code: String(value) };
    }
    if (Array.isArray(value) && !parents.includes(value)) {
      return value.map((item) => {
        const description = describeValue(item, [...parents, value]);

        return typeof description === 'object' && 'text' in description
          ? { text: replaceLineBreaks(description.text) }
          : description;
      });
    }
    return {
      text:
        typeof value === 'function' ? String(value) : stringify(value, parents),
    };
  }

  /** Looks like JSON, but accepts any value, and objects in themselves. */
  function stringify(value: unknown, parents: unknown[] = []): string {
    if (typeof value === 'string') {
      return JSON.stringify(value);
    }
    if (typeof value === 'function') {
      return 'ƒ';
    }
    if (value !== Object(value)) {
      return String(value);
    }
    if (parents.includes(value)) {
      return '[Circular]';
    }
    const object = value as object;
    const describe = (item: unknown) =>
      replaceLineBreaks(stringify(item, [...parents, object]));

    if (Array.isArray(object)) {
      return `[${object.map((item) => describe(item)).join(',')}]`;
    }
    if (object instanceof Map) {
      const entries = Array.from(
        object,
        ([key, item]) => `${describe(key)} => ${describe(item)}`,
      );
      return `Map(${object.size}) {${entries.join(',')}}`;
    }
    if (object instanceof Set) {
      const items = Array.from(object, (item) => describe(item));
      return `Set(${object.size}) {${items.join(',')}}`;
    }

    // An object without prototype cannot be converted
    const text =
      'toString' in object
        ? // oxlint-disable-next-line typescript/no-base-to-string -- replaced below
          String(object)
        : '[object Object]';

    if (text !== '[object Object]') {
      return text.replace(/^\[object ([^\]]+)]$/, '$1');
    }
    const entries = Object.entries(object).map(
      ([key, item]) => `${describe(key)}:${describe(item)}`,
    );
    return `{${entries.join(',')}}`;
  }

  return { describeError, describeValue };
}

export const { describeError, describeValue } = createLogDescriber();
