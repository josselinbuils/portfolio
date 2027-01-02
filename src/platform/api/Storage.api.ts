import express, { type Router } from 'express';
import path from 'node:path';

import { protect } from './auth/protect';
import { requireSession } from './auth/sessionRoutes';
import { HTTP_BAD_REQUEST, HTTP_CONFLICT, HTTP_NOT_FOUND } from './constants';
import { handleError } from './handleError';
import { HttpError } from './HttpError';
import { createQueue } from './utils/createQueue';
import { readJSON, writeFile } from './utils/files';

type Stored = { value?: unknown; version: number };

const KEYS = ['code-files', 'sheet-links'];
const MAX_SIZE = '2mb';
/** Out of what the server gives to the browsers, and kept between the deployments. */
const STORAGE_PATH = path.join(process.cwd(), 'data', 'Storage');

/** The changes wait for each other, as each one starts from the last file. */
const enqueue = createQueue();

/** What the apps keep for the owner only, one file per key. */
export default (router: Router) => {
  router.use(protect);
  // Comes before the bodies, which can be large
  router.use(requireSession);

  router
    .route('/:key')
    .get(async ({ params: { key } }, res) => {
      res.json(await read(key));
    })
    .put(
      express.json({ limit: MAX_SIZE }),
      async ({ body, params: { key } }, res) => {
        const { value, version } = (body ?? {}) as Partial<Stored>;

        if (value === undefined) {
          throw new HttpError(HTTP_BAD_REQUEST, 'The value is missing');
        }
        await enqueue(async () => {
          const last = await read(key);

          if (version !== last.version) {
            throw new HttpError(HTTP_CONFLICT, 'Changed on another device');
          }
          await writeFile(
            getPath(key),
            JSON.stringify({
              value,
              version: last.version + 1,
            } satisfies Stored),
          );
        });
        res.json({});
      },
    );

  router.use(handleError);
};

function getPath(key: string): string {
  if (!KEYS.includes(key)) {
    throw new HttpError(HTTP_NOT_FOUND, 'Unknown key');
  }
  return path.join(STORAGE_PATH, `${key}.json`);
}

async function read(key: string): Promise<Stored> {
  return (await readJSON<Stored>(getPath(key))) ?? { version: 0 };
}
