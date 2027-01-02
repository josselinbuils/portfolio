import { type Router } from 'express';

import { protect } from '@/platform/api/auth/protect';
import { requireSession } from '@/platform/api/auth/sessionRoutes';
import { handleError } from '@/platform/api/handleError';

import { ChargerLog } from './ChargerLog';

/** The logs tell when someone is home, so all of it is only for the owner. */
export default (router: Router) => {
  const log = new ChargerLog();

  router.use(protect, requireSession);

  router.get('/log', async ({ query: { after, id } }, res) => {
    res.json(await log.read(id, Number(after)));
  });

  router.use(handleError);
};
