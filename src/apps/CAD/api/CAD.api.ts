import express, {
  type NextFunction,
  type Request,
  type Response,
  type Router,
} from 'express';

import {
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_ERROR,
} from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';
import { Logger } from '@/platform/api/Logger';
import { sendError } from '@/platform/api/sendError';

import { protect } from './auth/protect';
import {
  getSession,
  requireSession,
  signIn,
  signOut,
} from './auth/sessionRoutes';
import { addSamples } from './projects/addSamples';
import {
  parseChange,
  parseContent,
  parseName,
  parseOrder,
  parseVersion,
  toRecord,
} from './projects/parseBody';
import {
  addVersion,
  createProject,
  getDocument,
  getModel,
  getPicture,
  getSampleVersion,
  getVersions,
  listProjects,
  listSamples,
  orderProjects,
  saveModel,
  updateProject,
} from './projects/projectStore';

const GZIP = Buffer.from([0x1f, 0x8b]);
const MAX_ORDER_SIZE = '100kb';
/** A project can hold imported STEP, STL or 3MF files. */
const MAX_PROJECT_SIZE = '40mb';
const MAX_SMALL_SIZE = '4kb';
/** Asked again each time, as the owner can take a sample back. */
const PUBLIC = { 'Cache-Control': 'no-cache' };

export default async (router: Router) => {
  router.use(protect);

  router
    .route('/session')
    .get(getSession)
    .post(express.json({ limit: MAX_SMALL_SIZE }), signIn)
    .delete(signOut);

  // What anyone can see

  router.get('/samples', async (_, res) => {
    res.json(await listSamples());
  });

  router.get('/samples/:id/document', async ({ params: { id } }, res) => {
    await sendDocument(res.set(PUBLIC), id, await getSampleVersion(id));
  });

  router.get('/samples/:id/model', async ({ params: { id } }, res) => {
    await sendModel(res.set(PUBLIC), id, await getSampleVersion(id));
  });

  router.get('/samples/:id/picture', async ({ params: { id } }, res) => {
    await sendPicture(res.set(PUBLIC), id, await getSampleVersion(id));
  });

  // What is only for the owner. Comes before the bodies, which can be large.

  router.use('/projects', requireSession);

  router
    .route('/projects')
    .get(async (_, res) => {
      res.json(await listProjects());
    })
    .post(express.json({ limit: MAX_PROJECT_SIZE }), async (req, res) => {
      const { isSample, name } = toRecord(req.body);

      res.json(
        await createProject(
          parseName(name),
          isSample === true,
          parseContent(req.body),
        ),
      );
    });

  router.put(
    '/projects/order',
    express.json({ limit: MAX_ORDER_SIZE }),
    async ({ body }, res) => {
      await orderProjects(parseOrder(body));
      res.json(await listProjects());
    },
  );

  router.patch(
    '/projects/:id',
    express.json({ limit: MAX_SMALL_SIZE }),
    async ({ body, params: { id } }, res) => {
      res.json(await updateProject(id, parseChange(body)));
    },
  );

  router
    .route('/projects/:id/versions')
    .get(async ({ params: { id } }, res) => {
      res.json(await getVersions(id));
    })
    .post(
      express.json({ limit: MAX_PROJECT_SIZE }),
      async ({ body, params: { id } }, res) => {
        const baseVersion = parseVersion(toRecord(body).baseVersion);
        res.json(await addVersion(id, baseVersion, parseContent(body)));
      },
    );

  router.get(
    '/projects/:id/versions/:version/document',
    async ({ params: { id, version } }, res) => {
      await sendDocument(res, id, parseVersion(version));
    },
  );

  router
    .route('/projects/:id/versions/:version/model')
    .get(async ({ params: { id, version } }, res) => {
      await sendModel(res, id, parseVersion(version));
    })
    .put(
      express.raw({ limit: MAX_PROJECT_SIZE }),
      async ({ body, params: { id, version } }, res) => {
        if (!Buffer.isBuffer(body) || !body.subarray(0, 2).equals(GZIP)) {
          throw new HttpError(HTTP_BAD_REQUEST, 'Invalid model');
        }
        await saveModel(id, parseVersion(version), body);
        res.json({});
      },
    );

  router.get(
    '/projects/:id/versions/:version/picture',
    async ({ params: { id, version } }, res) => {
      await sendPicture(res, id, parseVersion(version));
    },
  );

  router.use(handleError);

  try {
    await addSamples();
  } catch (error) {
    // The other apps do not need them
    Logger.error(String((error as Error).stack));
  }
};

function handleError(
  error: Error & { status?: number },
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(error);
    return;
  }
  const { status = HTTP_INTERNAL_ERROR } = error;

  sendError(
    req,
    res,
    error instanceof HttpError || status >= HTTP_INTERNAL_ERROR
      ? error
      : // The message of a body that cannot be read would show a part of it in the logs
        new HttpError(status, 'Invalid request'),
  );
}

async function sendDocument(
  res: Response,
  id: string,
  version: number,
): Promise<void> {
  const document = await getDocument(id, version);
  res.set('Content-Encoding', 'gzip').type('json').send(document);
}

async function sendModel(
  res: Response,
  id: string,
  version: number,
): Promise<void> {
  const model = await getModel(id, version);
  res.set('Content-Encoding', 'gzip').type('bin').send(model);
}

async function sendPicture(
  res: Response,
  id: string,
  version: number,
): Promise<void> {
  const { content, type } = await getPicture(id, version);
  res.type(type).send(content);
}
