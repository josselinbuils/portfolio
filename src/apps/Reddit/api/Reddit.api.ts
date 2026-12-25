import { type Router } from 'express';

import { asyncRoute } from '@/platform/api/asyncRoute';

import { getComments } from './getComments';
import { getPosts } from './getPosts';
import { getSubreddit } from './getSubreddit';
import { getThumbnail } from './getThumbnail';

export default (router: Router) => {
  router.get('/r/:subreddit', asyncRoute(getSubreddit));
  router.get(
    '/r/:subreddit/hot',
    asyncRoute((req) => getPosts(req, 'hot')),
  );
  router.get(
    '/r/:subreddit/top',
    asyncRoute((req) => getPosts(req, 'top')),
  );
  router.get('/r/:subreddit/comments/:id', asyncRoute(getComments));
  router.get('/thumbnail', asyncRoute(getThumbnail));
};
