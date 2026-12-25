import { type Router } from 'express';

import { asyncRoute } from '@/platform/api/asyncRoute';

import { getHackerNewsComments } from './hackerNews/getHackerNewsComments';
import { getHackerNewsPosts } from './hackerNews/getHackerNewsPosts';
import { getRedditComments } from './reddit/getRedditComments';
import { getRedditPosts } from './reddit/getRedditPosts';

export default (router: Router) => {
  router.get('/hackernews/:list', asyncRoute(getHackerNewsPosts));
  router.get('/hackernews/comments/:id', asyncRoute(getHackerNewsComments));
  router.get(
    '/reddit/:subreddit/hot',
    asyncRoute((req) => getRedditPosts(req, 'hot')),
  );
  router.get(
    '/reddit/:subreddit/top',
    asyncRoute((req) => getRedditPosts(req, 'top')),
  );
  router.get('/reddit/:subreddit/comments/:id', asyncRoute(getRedditComments));
};
