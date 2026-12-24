import { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';

import { HTTP_NOT_FOUND } from '@/platform/api/constants';

import { DATASETS_PATH, MAX_AGE } from './constants';

export async function getDataset(req: Request, res: Response): Promise<void> {
  const dataset = req.params.dataset as string;
  const fileNames = await fs.readdir(DATASETS_PATH);

  // Only accepts exact file names to prevent path traversal
  if (!fileNames.includes(dataset)) {
    res.status(HTTP_NOT_FOUND).send('Dataset not found');
    return;
  }

  const compressedDataset = `${dataset}.gz`;
  const isCompressed = fileNames.includes(compressedDataset);

  const headers: Record<string, string> = {
    'Cache-Control': `public, max-age=${MAX_AGE}, immutable`,
    'Content-Type': 'application/octet-stream',
  };

  if (isCompressed) {
    const { size } = await fs.stat(path.join(DATASETS_PATH, dataset));

    headers['Access-Control-Expose-Headers'] = 'Content-Length-Uncompressed';
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length-Uncompressed'] = size.toString();
  }

  res.sendFile(isCompressed ? compressedDataset : dataset, {
    acceptRanges: false,
    headers,
    root: DATASETS_PATH,
  });
}
