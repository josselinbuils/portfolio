import { useEffect } from 'preact/hooks';

import { stopKernel } from '../kernel/kernelClient';
import { rebuild } from '../store/actions';
import { useCADStore } from '../store/useCADStore';

let windowsCount = 0;

/** Runs the kernel while a window of the app is open, as it takes a lot of memory. */
export function useKernel(): void {
  useEffect(() => {
    windowsCount++;

    if (windowsCount === 1) {
      // The last window stopped the kernel, maybe while it was building
      useCADStore.setState({ message: undefined });
      void rebuild();
    }
    return () => {
      windowsCount--;

      if (windowsCount === 0) {
        stopKernel();
      }
    };
  }, []);
}
