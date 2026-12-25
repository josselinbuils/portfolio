import type * as describeLog from '../describeLog';

import {
  type SandboxApi,
  type SandboxLog,
  type SandboxQuestion,
  type SandboxRequest,
  type SandboxResponse,
} from './interfaces';

/**
 * Body of the worker running the code of the user. It is sent as text, so it
 * can only use its parameters and the globals of a worker.
 */
export function runUserCode(
  describeError: typeof describeLog.describeError,
  describeValue: typeof describeLog.describeValue,
  maxLogsPerTask: number,
): void {
  self.onmessage = ({ ports: [port] }: MessageEvent) => {
    // The code of the user can change any global, prototypes included
    const send = port.postMessage.bind(port) as (
      response: SandboxResponse,
    ) => void;
    const setTimer = setTimeout.bind(self);
    const logError = console.error.bind(console);
    const logInfo = console.log.bind(console);

    const callbacks: Record<
      string,
      ((data: unknown, context: unknown) => unknown) | undefined
    > = {};
    let logCount = 0;
    /** Name of the callback that has to answer. */
    let pendingCallbackName: string | undefined;

    function fail(error: unknown): void {
      send({
        message: describeError(error) ?? 'Unknown error',
        type: 'failure',
      });
    }

    /** An endless loop must not fill the memory of the page with logs. */
    function sendLog(log: SandboxLog): void {
      if (logCount === 0) {
        setTimer(() => {
          logCount = 0;
        });
      }
      logCount++;

      if (logCount <= maxLogsPerTask) {
        send(log);
      }
    }

    async function answer({
      callbackName,
      context,
      data,
      timeMs,
    }: SandboxQuestion): Promise<void> {
      const callback = callbacks[callbackName];
      const endTime = performance.now() + timeMs;

      pendingCallbackName = callbackName;

      try {
        if (callback === undefined) {
          throw new Error(`${callbackName}() has not been called.`);
        }
        await callback(data, {
          ...context,
          timeLeft: () => endTime - performance.now(),
        });
      } catch (error) {
        fail(error);
      }
    }

    function createApi({ answers }: SandboxApi): Record<string, unknown> {
      const functions: Record<string, unknown> = {
        start: () => {
          send({ type: 'start' });
        },
      };

      for (const [callbackName, answerName] of Object.entries(answers)) {
        functions[callbackName] = (callback: () => unknown) => {
          callbacks[callbackName] = callback;
        };
        functions[answerName] = (...values: unknown[]) => {
          if (pendingCallbackName === callbackName) {
            pendingCallbackName = undefined;
            send({ type: 'answer', values });
          } else {
            fail(new Error('This is not your turn!'));
          }
        };
      }
      return functions;
    }

    console.error = (error?: unknown) => {
      logError(error);
      const message = describeError(error);

      if (message !== undefined) {
        sendLog({ message, type: 'error' });
      }
    };

    console.log = (...values: unknown[]) => {
      logInfo(...values);
      sendLog({ type: 'log', values: values.map((v) => describeValue(v)) });
    };

    Object.assign(self, { window: self });

    port.onmessage = ({ data }: MessageEvent<SandboxRequest>) => {
      if (data.type === 'ask') {
        void answer(data.question);
        return;
      }
      if (data.api) {
        Object.assign(self, { [data.api.name]: createApi(data.api) });
      }
      try {
        // Evaluating the code of the user is the whole point of the console
        const result = self.eval(data.code) as unknown;

        if (result !== undefined) {
          console.log(result);
        }
      } catch (error) {
        console.error(error);
      }
      send({ type: 'evaluated' });
    };
  };
}
