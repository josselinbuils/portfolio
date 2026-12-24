import { useEffect, useState } from 'preact/hooks';

import {
  onFailure,
  requestAdapter,
} from '../components/ViewportElement/renderers/webgpu/utils/sharedResources';

/** Becomes false when the GPU is missing, or lost for good. */
export function useHasWebGPU(): boolean {
  const [hasWebGPU, setHasWebGPU] = useState(true);

  useEffect(() => {
    requestAdapter().catch(() => setHasWebGPU(false));

    return onFailure.subscribe(() => setHasWebGPU(false));
  }, []);

  return hasWebGPU;
}
