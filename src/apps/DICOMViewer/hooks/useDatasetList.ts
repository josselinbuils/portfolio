import { useEffect, useState } from 'preact/hooks';

import { cancelable } from '@/platform/utils/cancelable';
import { getBaseURL } from '@/platform/utils/getBaseURL';
import { preloadImage } from '@/platform/utils/preloadImage';

import { type DatasetDescriptor } from '../interfaces/DatasetDescriptor';

export function useDatasetList(
  onError: (message: string) => void,
): DatasetDescriptor[] | undefined {
  const [descriptors, setDescriptors] = useState<DatasetDescriptor[]>();

  useEffect(() => {
    const [promise, cancel] = cancelable(loadDatasetList());
    promise.then(setDescriptors).catch((error: unknown) => {
      setDescriptors([]);
      onError('Unable to retrieve datasets');
      console.error(error);
    });
    return cancel;
  }, [onError]);

  return descriptors;
}

async function loadDatasetList(): Promise<DatasetDescriptor[]> {
  const response = await fetch(`${getBaseURL()}/api/DICOMViewer/list`);
  const descriptors = (await response.json()) as DatasetDescriptor[];

  await Promise.all(
    descriptors.flatMap(({ previewURL }) =>
      previewURL ? [preloadImage(previewURL)] : [],
    ),
  );
  return descriptors;
}
