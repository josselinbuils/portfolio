import fs from 'node:fs/promises';
import path from 'node:path';

import { Logger } from '@/platform/api/Logger';
import { extendError } from '@/platform/utils/extendError';

import { type DatasetDescriptor } from '../interfaces/DatasetDescriptor';
import { computeFrames } from '../utils/computeFrames';
import { decodeFrames } from '../utils/decodeFrames';
import { get3DViewTypes } from '../utils/get3DViewTypes';
import { untar } from '../utils/untar';
import {
  DATASETS_PATH,
  DATASETS_URL,
  PREVIEWS_PATH,
  PREVIEWS_URL,
} from './constants';

export async function getDatasetDescriptors(): Promise<DatasetDescriptor[]> {
  Logger.info(`Loads datasets from ${DATASETS_PATH}`);

  try {
    return await Promise.all(
      (await fs.readdir(DATASETS_PATH))
        .filter(
          (fileName) => !fileName.startsWith('.') && !fileName.endsWith('.gz'),
        )
        .map(async (fileName) => {
          const { name } = path.parse(fileName);
          const url = `${DATASETS_URL}/${fileName}`;
          const preview = (await fs.readdir(PREVIEWS_PATH)).find((p) =>
            p.includes(name),
          );
          const previewURL = preview ? `${PREVIEWS_URL}/${preview}` : undefined;
          const is3D = await is3DDataset(fileName);
          const filePath = path.join(DATASETS_PATH, fileName);
          // The compressed copy is the one sent, if any
          const { size } = await fs
            .stat(`${filePath}.gz`)
            .catch(async () => fs.stat(filePath));

          return { is3D, name, previewURL, size, url };
        }),
    );
  } catch (error) {
    Logger.error(
      `Unable to compute datasets descriptors: ${(error as Error).stack}`,
    );
    return [];
  }
}

async function is3DDataset(fileName: string): Promise<boolean> {
  try {
    const { buffer } = await fs.readFile(path.join(DATASETS_PATH, fileName));
    const content = buffer;
    const files = fileName.endsWith('.tar')
      ? untar(content)
      : [{ content, name: fileName }];
    const frames = computeFrames(decodeFrames(files));
    return get3DViewTypes(frames).length > 0;
  } catch (error) {
    throw extendError(
      `Unable to determine if "${fileName}" is a 3D dataset`,
      error,
    );
  }
}
