import { onFetchProgress } from '@/platform/utils/onFetchProgress';

import { type DatasetDescriptor } from '../../../interfaces/DatasetDescriptor';
import { type DicomFrame } from '../../../models/DicomFrame';
import { decodeFrames } from '../../../utils/decodeFrames';
import { untar } from '../../../utils/untar';

export async function loadFrames(
  descriptor: DatasetDescriptor,
  onProgress: (progress: number) => void,
  signal: AbortSignal,
): Promise<DicomFrame[]> {
  const { name, url } = descriptor;
  const content = await getDICOMFile(url, onProgress, signal);
  const fileBuffers = url.endsWith('.tar')
    ? untar(content)
    : [{ content, name }];

  return decodeFrames(fileBuffers);
}

async function getDICOMFile(
  url: string,
  onProgress: (progress: number) => void,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  try {
    const response = await fetch(url, { signal }).then(
      onFetchProgress(onProgress),
    );
    return await response.arrayBuffer();
  } catch (error) {
    throw new Error(
      `Unable to retrieve DICOM file: ${(error as Error).stack}`,
      {
        cause: error,
      },
    );
  }
}
