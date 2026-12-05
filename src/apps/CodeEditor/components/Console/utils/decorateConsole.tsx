import { Fragment, type JSX } from 'preact';

import { type ListManager } from '@/platform/hooks/useList';
import { createGUID } from '@/platform/utils/createGUID';

import { highlightCode } from '../../../utils/highlightCode/highlightCode';
import { Shortcut } from '../../Shortcut/Shortcut';
import { type Log, LogLevel } from '../Log';

export function decorateConsole(logManager: ListManager<Log>): () => void {
  const originalConsoleError = console.error.bind(console.error);
  const originalConsoleLog = console.log.bind(console.log);

  console.error = (error?: unknown) => {
    originalConsoleError(error);

    if (error instanceof Error) {
      const position = error.stack?.match(
        /^[^\n]+\n[^\n]+<anonymous>:(\d+:\d+)/,
      );
      const formattedPosition = position ? `\n    at ${position[1]}` : '';

      logManager.push({
        id: createGUID(),
        level: LogLevel.Error,
        message: `${error.message}${formattedPosition}`.split('\n'),
      });
    } else if (error) {
      logManager.push({
        id: createGUID(),
        level: LogLevel.Error,
        message: (typeof error === 'object'
          ? JSON.stringify(error)
          : // eslint-disable-next-line @typescript-eslint/no-base-to-string -- primitives only
            String(error)
        ).split('\n'),
      });
    }
  };

  // Should not be async as it creates side effects as making eval function
  // return a promise
  console.log = (...args: unknown[]) => {
    originalConsoleLog(...args);

    const id = createGUID();

    logManager.push({
      id,
      level: LogLevel.Info,
      message: args.map((arg) => prettify(arg, id)),
    });
  };

  return () => {
    console.error = originalConsoleError;
    console.log = originalConsoleLog;
  };
}

function prettify(value: unknown, id: string): JSX.Element | string {
  let prettified: JSX.Element | string = String(value);

  const replaceLineBreaks = (str: string) => str.replace(/\n|\\n/g, '↵');
  const isPrimitive = value !== Object(value);

  if (typeof value === 'string') {
    prettified = (
      <>
        {value.split(/\[\[([^\]]+)]]/).map((part, index) =>
          index % 2 === 0 ? (
            // Parts of a static string, never reordered
            // eslint-disable-next-line @eslint-react/no-array-index-key
            <span key={`${id}-${index}`}>{part}</span>
          ) : (
            // eslint-disable-next-line @eslint-react/no-array-index-key
            <Shortcut key={`${id}-${index}`} keys={part.split('+')} />
          ),
        )}
      </>
    );
  } else if (isPrimitive) {
    prettified = highlightCode(String(value), 'javascript', 'react');
  } else if (Array.isArray(value)) {
    const items = (value as unknown[]).map((v) => prettify(v, id));
    prettified = (
      <>
        [
        {items.map((item, index) => (
          // Items of a logged array, never reordered
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <Fragment key={`${id}-${index}`}>
            {index > 0 && ', '}
            {typeof item === 'string' ? replaceLineBreaks(item) : item}
          </Fragment>
        ))}
        ]
      </>
    );
  } else if (
    value &&
    // Detects objects that do not override toString()
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    String(value) === '[object Object]'
  ) {
    prettified = replaceLineBreaks(JSON.stringify(value));
  }

  if (typeof prettified === 'string') {
    const matches = prettified.match(/^\[object ([^\]]+)]$/);

    if (matches !== null) {
      prettified = matches[1];
    }
  }

  return prettified;
}
