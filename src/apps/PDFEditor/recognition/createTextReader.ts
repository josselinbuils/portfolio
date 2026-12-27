import { Deferred } from '@josselinbuils/utils/Deferred';

// A type-only import, otherwise the worker also runs in the page
import type { TextReaderRequest, TextReaderResponse } from './textReaderWorker';

import { type RecognizedWord } from '../types/Text';

export type TextReader = {
  /** To call first. Downloads the engine the first time. */
  load: (onProgress: OnProgress) => Promise<unknown>;
  /** The picture is given away. The words are placed in points, `scale` being the pixels of the picture for each one. */
  read: (
    picture: ImageBitmap,
    scale: number,
    onProgress: OnProgress,
  ) => Promise<RecognizedWord[]>;
};

/** Gets the part that is done. */
type OnProgress = (ratio: number) => void;

/** Reads the text of pictures in a worker of its own, one at a time, until the signal is aborted. */
export function createTextReader(signal: AbortSignal): TextReader {
  const worker = new Worker(new URL('./textReaderWorker.ts', import.meta.url), {
    type: 'module',
  });
  let current:
    | { deferred: Deferred<RecognizedWord[]>; onProgress: OnProgress }
    | undefined;

  signal.addEventListener('abort', () => {
    worker.terminate();
    current?.deferred.reject(signal.reason);
  });
  worker.addEventListener('error', () =>
    current?.deferred.reject(
      new Error(
        'The text recognition could not be loaded. Check your connection.',
      ),
    ),
  );
  worker.addEventListener(
    'message',
    ({ data }: MessageEvent<TextReaderResponse>) => {
      if ('progress' in data) {
        current?.onProgress(data.progress);
      } else if ('error' in data) {
        current?.deferred.reject(new Error(data.error));
      } else {
        current?.deferred.resolve(data.words);
      }
    },
  );

  async function send(
    request: TextReaderRequest,
    onProgress: OnProgress,
    transfer: Transferable[] = [],
  ): Promise<RecognizedWord[]> {
    signal.throwIfAborted();
    const deferred = new Deferred<RecognizedWord[]>();

    current = { deferred, onProgress };
    worker.postMessage(request, transfer);
    return deferred.promise;
  }

  return {
    load: async (onProgress) => send({}, onProgress),
    read: async (picture, scale, onProgress) =>
      send({ picture, scale }, onProgress, [picture]),
  };
}
