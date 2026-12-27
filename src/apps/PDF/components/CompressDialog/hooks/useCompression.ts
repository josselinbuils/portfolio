import { useEffect, useState } from 'preact/hooks';

import {
  type AsyncEngineMethods,
  createEngineClient,
} from '../../../engine/core/createEngineClient';
import { type CompressionSource } from '../../../store/PDFApp';
import {
  type CompressedFile,
  type CompressionExtras,
  type CompressionSettings,
} from '../../../types/Document';

export type Compression = {
  /** Another one than the engine of the app: the open document cannot be lost. */
  engine: AsyncEngineMethods;
  error?: string;
  /** Once the file is read. */
  extras?: CompressionExtras;
  isRunning: boolean;
  /** Part that is done, unless it is not known. */
  progress?: number;
  /** The last one, which is not the one of the settings while it runs. */
  result?: CompressedFile;
};

type State = Omit<Compression, 'engine'>;

/** Of the settings, as each change starts again. */
const QUIET_MS = 400;

/** Compresses the file each time the settings change. */
export function useCompression(
  { file, password }: CompressionSource,
  settings: CompressionSettings,
): Compression {
  const [state, setState] = useState<State>({ isRunning: true });
  const change = (changes: Partial<State>) =>
    setState((current) => ({ ...current, ...changes }));
  const fail = (error: unknown) =>
    change({
      error: error instanceof Error ? error.message : String(error),
      isRunning: false,
    });
  const [client] = useState(() =>
    createEngineClient({
      onBlocked: () => {},
      onCrash: (error) =>
        change({ error, extras: undefined, isRunning: false }),
      onStateChange: () => {},
    }),
  );
  const { extras } = state;

  useEffect(() => {
    const { engine, stop } = client;

    engine
      .openFile(file, password)
      .then(async () => change({ extras: await engine.getCompressionExtras() }))
      .catch(fail);

    return () => stop();
  }, [client, file, password]);

  useEffect(() => {
    if (!extras) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const engine = client.withSignal(signal);

    async function run(): Promise<void> {
      for (;;) {
        const { progress, result } = await engine.compress(settings);

        if (signal.aborted) {
          return;
        }
        if (result) {
          change({ isRunning: false, result });
          return;
        }
        change({ progress });
      }
    }

    change({ error: undefined, isRunning: true, progress: undefined });
    const timeout = setTimeout(
      () =>
        void run().catch((error: unknown) => {
          if (!signal.aborted) {
            fail(error);
          }
        }),
      QUIET_MS,
    );

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [client, extras, settings]);

  return { ...state, engine: client.engine };
}
