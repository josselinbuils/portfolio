import { Deferred } from '@josselinbuils/utils/Deferred';

// Without inline types, which would keep the imports and load the engine in the page
import type { EngineMethods } from './createMethods';
import type { EngineRequest, EngineResponse } from './engineWorker';

import { type DocumentState } from '../../types/Document';
import { type PagePicture } from '../../types/Page';

export type AsyncEngineMethods = {
  [Method in keyof EngineMethods]: (
    ...args: Parameters<EngineMethods[Method]>
  ) => Promise<Awaited<ReturnType<EngineMethods[Method]>>>;
};

export type EngineClient = {
  engine: AsyncEngineMethods;
  /** To call when the window is closed. */
  stop: () => void;
  /**
   * The same methods for results that may no longer be needed, such as the
   * drawing of a page that is scrolled away: once the signal is aborted they are
   * skipped, and their promises rejected with its reason.
   */
  withSignal: (signal: AbortSignal) => AsyncEngineMethods;
};

type EngineEvents = {
  /** Nothing was answered for a long time: the command may never end. `giveUp` stops it, and loses the document. */
  onBlocked: (giveUp: () => void) => void;
  /** The worker is lost with the document. The next call starts a new one, where a file has to be opened. */
  onCrash: (message: string) => void;
  /** Called before the promise of the command that changed something is resolved. */
  onStateChange: (state: DocumentState) => void;
};

const BLOCKED_MS = 20_000;
const LOADING_ERROR =
  'The PDF engine could not be loaded. Check your connection.';

/** One worker, with one open document. */
export function createEngineClient({
  onBlocked,
  onCrash,
  onStateChange,
}: EngineEvents): EngineClient {
  const deferredMap = new Map<number, Deferred<any>>();
  let blockedTimeout: ReturnType<typeof setTimeout> | undefined;
  /** The worker has answered once. */
  let isLoaded = false;
  let nextId = 0;
  let worker: undefined | Worker;

  /** From the last answer. */
  function watchBlocking(): void {
    const currentWorker = worker;
    const isWaiting = () => worker === currentWorker && deferredMap.size > 0;

    clearTimeout(blockedTimeout);

    if (isLoaded && isWaiting()) {
      blockedTimeout = setTimeout(() => {
        if (isWaiting()) {
          onBlocked(() => {
            if (isWaiting()) {
              const message = 'The PDF engine was stopped.';

              stop(message);
              onCrash(message);
            }
          });
          watchBlocking();
        }
      }, BLOCKED_MS);
    }
  }

  async function exec(
    method: keyof EngineMethods,
    args: unknown[],
    signal?: AbortSignal,
  ): Promise<unknown> {
    signal?.throwIfAborted();

    const deferred = new Deferred<unknown>();
    const id = nextId++;
    const currentWorker = (worker ??= startWorker());
    const cancel = () => {
      deferredMap.delete(id);
      currentWorker.postMessage({ canceledId: id } satisfies EngineRequest);
      deferred.reject(signal?.reason);
    };

    deferredMap.set(id, deferred);

    if (deferredMap.size === 1) {
      watchBlocking();
    }
    currentWorker.postMessage({ args, id, method } satisfies EngineRequest);
    signal?.addEventListener('abort', cancel, { once: true });

    try {
      return await deferred.promise;
    } finally {
      signal?.removeEventListener('abort', cancel);
    }
  }

  function startWorker(): Worker {
    const newWorker = new Worker(
      new URL('./engineWorker.ts', import.meta.url),
      { type: 'module' },
    );
    isLoaded = false;
    const handleCrash = (message: string) => {
      if (worker === newWorker) {
        stop(message);
        onCrash(message);
      }
    };

    newWorker.addEventListener(
      'message',
      ({ data }: MessageEvent<EngineResponse>) => {
        const deferred = deferredMap.get(data.id);
        deferredMap.delete(data.id);
        isLoaded = true;
        watchBlocking();

        if (data.state) {
          onStateChange(data.state);
        }
        if ('result' in data) {
          deferred?.resolve(data.result);

          if (!deferred) {
            // Canceled while it was drawn
            (data.result as Partial<PagePicture> | undefined)?.pixels?.close();
          }
        } else {
          deferred?.reject(new Error(data.error));

          if (data.isFatal) {
            handleCrash(data.error);
          }
        }
      },
    );
    newWorker.addEventListener('error', () =>
      handleCrash(isLoaded ? 'The PDF engine stopped.' : LOADING_ERROR),
    );

    return newWorker;
  }

  function stop(reason = 'The PDF engine is stopped.'): void {
    worker?.terminate();
    worker = undefined;
    deferredMap.forEach((deferred) => deferred.reject(new Error(reason)));
    deferredMap.clear();
    clearTimeout(blockedTimeout);
  }

  const withSignal = (signal?: AbortSignal) =>
    new Proxy({} as AsyncEngineMethods, {
      get: (_, method) =>
        // It would be taken for a promise when it is awaited
        method === 'then'
          ? undefined
          : async (...args: unknown[]) =>
              exec(method as keyof EngineMethods, args, signal),
    });

  return { engine: withSignal(), stop, withSignal };
}
