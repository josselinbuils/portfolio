import type { createLogDescriber } from '../describeLog';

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
  { describeError, describeValue }: ReturnType<typeof createLogDescriber>,
  maxLogsPerTask: number,
): void {
  self.onmessage = ({ ports: [port] }: MessageEvent) => {
    // The code of the user can change any global, prototypes included
    const send = port.postMessage.bind(port) as (
      response: SandboxResponse,
    ) => void;
    const clearTimer = clearTimeout.bind(self);
    const setRepeatedTimer = setInterval.bind(self);
    const setTimer = setTimeout.bind(self);
    const logError = console.error.bind(console);

    const callbacks: Record<
      string,
      ((data: unknown, context: unknown) => unknown) | undefined
    > = {};
    const pendingTimers = new Set<unknown>();
    let isActive = true;
    let logCount = 0;
    /** Name of the callback that has to answer. */
    let pendingCallbackName: string | undefined;

    function fail(error: unknown): void {
      send({ message: describeError(error), type: 'failure' });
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

    function canBeParsed(code: string): boolean {
      try {
        // oxlint-disable-next-line typescript/no-implied-eval -- never called
        return Boolean(new Function(code));
      } catch {
        return false;
      }
    }

    function sendError(...values: unknown[]): void {
      sendLog({ message: describeError(...values), type: 'error' });
    }

    /** Waits for the end of the task, which can start and end timers. */
    function updateActivity(): void {
      setTimer(() => {
        if (isActive !== pendingTimers.size > 0) {
          isActive = !isActive;
          send({ isActive, type: 'activity' });
        }
      });
    }

    function addTimer<T>(id: T): T {
      pendingTimers.add(id);
      updateActivity();
      return id;
    }

    function removeTimer(id: unknown): void {
      pendingTimers.delete(id);
      updateActivity();
    }

    function cancelTimer(id?: number): void {
      clearTimer(id);
      removeTimer(id);
    }

    function startTimer(
      handler: TimerHandler,
      delay?: number,
      ...values: unknown[]
    ): unknown {
      const id = setTimer(handler, delay, ...values);
      // Called just after the handler, as timers of a same delay are in order
      setTimer(removeTimer, delay, id);
      return addTimer(id);
    }

    console.error = (...values: unknown[]) => {
      logError(...values);
      sendError(...values);
    };

    for (const method of ['debug', 'info', 'log', 'table', 'warn'] as const) {
      const print = console[method].bind(console);

      console[method] = (...values: unknown[]) => {
        print(...values);
        sendLog({ type: 'log', values: values.map((v) => describeValue(v)) });
      };
    }

    self.addEventListener('error', ({ colno, error, lineno }) => {
      const message = describeError(error);

      sendLog({
        message:
          error instanceof SyntaxError && !message.includes('\n    at ')
            ? `${message}\n    at ${lineno}:${colno}`
            : message,
        type: 'error',
      });
    });
    self.addEventListener('unhandledrejection', ({ reason }) =>
      sendError(reason),
    );

    Object.assign(self, {
      cancelAnimationFrame: cancelTimer,
      clearInterval: cancelTimer,
      clearTimeout: cancelTimer,
      // Nothing is drawn, so a timer is enough
      requestAnimationFrame: (callback: FrameRequestCallback) =>
        startTimer(() => callback(performance.now()), 16),
      setInterval: (
        handler: TimerHandler,
        delay?: number,
        ...values: unknown[]
      ) => addTimer(setRepeatedTimer(handler, delay, ...values)),
      setTimeout: startTimer,
      window: self,
    });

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

        // A code without any value gives its directive
        if (
          result !== undefined &&
          result !== 'use strict' &&
          !(result instanceof Promise)
        ) {
          console.log(result);
        }
      } catch (error) {
        if (error instanceof SyntaxError && !canBeParsed(data.code)) {
          // Fails the same way, but in an event that has the position
          setTimer(data.code);
        } else {
          console.error(error);
        }
      }
      updateActivity();
    };
  };
}
