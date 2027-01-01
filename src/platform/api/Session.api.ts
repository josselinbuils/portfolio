import express, { type Router } from 'express';

import { protect } from './auth/protect';
import { getSession, signIn, signOut } from './auth/sessionRoutes';
import { handleError } from './handleError';

/** Session of the owner, the same for all the apps. */
export default (router: Router) => {
  router.use(protect);

  router
    .route('/')
    .get(getSession)
    .post(express.json({ limit: '4kb' }), signIn)
    .delete(signOut);

  router.use(handleError);
};
