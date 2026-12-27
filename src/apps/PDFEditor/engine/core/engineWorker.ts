import wasmUrl from '@embedpdf/engine-runtime-wasm32/embedpdf.wasm?url';

import { type DocumentState } from '../../types/Document';
import { createMethods, type EngineMethods } from './createMethods';
import { Engine } from './Engine';
import { loadPdfium } from './loadPdfium';

export type EngineRequest =
  | { args: unknown[]; id: number; method: keyof EngineMethods }
  /** The result of this request is no longer needed. */
  | { canceledId: number };

export type EngineResponse = (
  | {
      error: string;
      /** The worker cannot be used any more. */
      isFatal: boolean;
    }
  | { result: unknown }
) & {
  id: number;
  /** Only when it has changed. */
  state?: DocumentState;
};

type Job = Extract<EngineRequest, { id: number }>;

/** Done when there is nothing else to do. */
const BACKGROUND_METHODS = new Set<keyof EngineMethods>([
  'drawThumbnail',
  'searchText',
]);

const ready = WebAssembly.compileStreaming(fetch(wasmUrl))
  .then(loadPdfium)
  .then((pdfium) => {
    const engine = new Engine(pdfium);
    return { engine, methods: createMethods(engine), pdfium };
  });

const turn = new MessageChannel();
let jobs: Job[] = [];
let isBusy = false;
let sentState: DocumentState | undefined;

self.addEventListener('message', ({ data }: MessageEvent<EngineRequest>) => {
  if ('canceledId' in data) {
    jobs = jobs.filter(({ id }) => id !== data.canceledId);
  } else {
    jobs.push(data);
    planNextJob();
  }
});

// Between two jobs, the messages that came in the meantime are received: they may cancel the next ones
turn.port1.onmessage = async () => {
  const job =
    jobs.find(({ method }) => !BACKGROUND_METHODS.has(method)) ?? jobs.at(0);

  if (job) {
    jobs = jobs.filter((item) => item !== job);
    // The engine could not be loaded, or cannot answer: the page gets the error event of the worker
    await run(job).catch(reportError);
  }
  isBusy = false;

  if (jobs.length > 0) {
    planNextJob();
  }
};

/** A sentence for the visitor is a plain `Error`. The other ones are failures of the code. */
function getMessage(error: unknown): string {
  if (error instanceof Error && error.constructor === Error) {
    return error.message;
  }
  console.error(error);
  return 'This could not be done because of an error in the app.';
}

/** The memory of the wasm is in an unknown state after this. */
function isCrash(error: unknown): boolean {
  return (
    !(error instanceof Error) ||
    error instanceof WebAssembly.RuntimeError ||
    // Its stack is full
    /call stack|recursion/.test(error.message)
  );
}

function planNextJob(): void {
  if (!isBusy) {
    isBusy = true;
    turn.port2.postMessage(undefined);
  }
}

async function run({ args, id, method }: Job): Promise<void> {
  const { engine, methods, pdfium } = await ready;

  try {
    const result = await (methods[method] as (...params: unknown[]) => unknown)(
      ...args,
    );

    if (engine.hasDocument && engine.document.source.isLost) {
      throw new Error(
        'The file has changed on the disk since it was opened. Open it again.',
      );
    }
    send({ id, result }, engine);
  } catch (error) {
    if (isCrash(error)) {
      console.error(error);
      self.postMessage({
        error: pdfium.isMemoryFull()
          ? 'This file needs more memory than the app can use.'
          : 'The PDF engine stopped on this file.',
        id,
        isFatal: true,
      } satisfies EngineResponse);
    } else {
      send({ error: getMessage(error), id, isFatal: false }, engine);
    }
  }
}

function send(response: EngineResponse, engine: Engine): void {
  const state = engine.hasDocument ? engine.document.state : undefined;
  const pixels =
    'result' in response &&
    (response.result as { pixels?: unknown } | undefined)?.pixels;

  self.postMessage(
    { ...response, state: state === sentState ? undefined : state },
    { transfer: pixels instanceof ImageBitmap ? [pixels] : [] },
  );
  sentState = state;
}
