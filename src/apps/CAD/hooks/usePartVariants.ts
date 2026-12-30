import { useEffect, useState } from 'preact/hooks';

import { type CataloguePart } from '../types/CataloguePart';
import { getVariants } from '../utils/partsLibrary/libraryClient';

/** All the sizes of the first part it is given, or of its id. */
export function usePartVariants(partOrId: CataloguePart | string): {
  error?: string;
  parts?: CataloguePart[];
} {
  const [initialPart] = useState(partOrId);
  const [result, setResult] = useState<ReturnType<typeof usePartVariants>>({});

  useEffect(() => {
    let isCurrent = true;
    const update = (newResult: typeof result) => {
      if (isCurrent) {
        setResult(newResult);
      }
    };
    getVariants(initialPart).then(
      (parts) => update({ parts }),
      (reason: unknown) => update({ error: (reason as Error).message }),
    );

    return () => {
      isCurrent = false;
    };
  }, [initialPart]);

  return result;
}
