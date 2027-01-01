import { Deferred } from '@josselinbuils/utils/Deferred';

// Without inline types, which would keep the import and load the kernel in the page
import type { Kernel, KernelRequest, KernelResponse } from './kernelWorker';

import { useProgressStore } from '../store/useProgressStore';

const deferredMap = new Map<number, Deferred<any>>();
let nextId = 0;
let worker: Worker | undefined;

export const kernelClient: Kernel = {
  checkPrint: async (...args) => exec('checkPrint', args),
  cleanUp: async (...args) => exec('cleanUp', args),
  exportFile: async (...args) => exec('exportFile', args),
  findRounding: async (...args) => exec('findRounding', args),
  measure: async (...args) => exec('measure', args),
  rebuild: async (...args) => exec('rebuild', args),
};

/** It takes a while, so it can be done before the first request. */
export function startKernel(): void {
  worker ??= startWorker();
}

/** The next request starts a new worker. */
export function stopKernel(reason = 'The CAD kernel is stopped.'): void {
  worker?.terminate();
  worker = undefined;
  deferredMap.forEach((deferred) => deferred.reject(new Error(reason)));
  deferredMap.clear();
  useProgressStore.setState({ preview: undefined, progress: undefined });
}

async function exec<Method extends keyof Kernel>(
  method: Method,
  args: Parameters<Kernel[Method]>,
): Promise<Awaited<ReturnType<Kernel[Method]>>> {
  const deferred = new Deferred<Awaited<ReturnType<Kernel[Method]>>>();
  const id = nextId++;

  deferredMap.set(id, deferred);
  startKernel();
  worker!.postMessage({ args, id, method } satisfies KernelRequest);

  return deferred.promise;
}

function startWorker(): Worker {
  const newWorker = new Worker(new URL('./kernelWorker.ts', import.meta.url), {
    type: 'module',
  });

  newWorker.addEventListener(
    'message',
    ({ data }: MessageEvent<KernelResponse>) => {
      if ('progress' in data) {
        useProgressStore.setState({ progress: data.progress });
      } else if ('preview' in data) {
        useProgressStore.setState({ preview: data.preview });
      } else if ('error' in data) {
        console.error(data.error);
        stopKernel(
          'The CAD kernel failed on this operation. Undo it to go on.',
        );
      } else {
        useProgressStore.setState({ preview: undefined, progress: undefined });
        deferredMap.get(data.id)?.resolve(data.result);
        deferredMap.delete(data.id);
      }
    },
  );
  newWorker.addEventListener('error', () =>
    stopKernel('The CAD kernel could not be loaded. Check your connection.'),
  );

  return newWorker;
}
