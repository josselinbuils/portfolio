import { type Request, type Router } from 'express';

import { asyncRoute } from '@/platform/api/asyncRoute';

import { remember } from '../utils/remember';
import { getHackerNewsComments } from './hackerNews/getHackerNewsComments';
import { getHackerNewsPosts } from './hackerNews/getHackerNewsPosts';
import { getMoreRedditComments } from './reddit/getMoreRedditComments';
import { getRedditComments } from './reddit/getRedditComments';
import { getRedditPosts } from './reddit/getRedditPosts';
import { searchRedditPosts } from './reddit/searchRedditPosts';

export default (router: Router) => {
  router.get('/hackernews/:list', rememberedRoute(getHackerNewsPosts));
  router.get(
    '/hackernews/comments/:id',
    rememberedRoute(getHackerNewsComments),
  );
  router.get('/reddit/search', rememberedRoute(searchRedditPosts));
  router.get(
    '/reddit/:subreddit/hot',
    rememberedRoute((req) => getRedditPosts(req, 'hot')),
  );
  router.get(
    '/reddit/:subreddit/top',
    rememberedRoute((req) => getRedditPosts(req, 'top')),
  );
  router.get(
    '/reddit/:subreddit/comments/:id',
    rememberedRoute(getRedditComments),
  );
  router.get(
    '/reddit/:subreddit/comments/:id/more',
    rememberedRoute(getMoreRedditComments),
  );
};

/** Spares the sites the same question for every visitor. */
function rememberedRoute(getAnswer: (req: Request) => Promise<unknown>) {
  return asyncRoute((req) => remember(req.url, () => getAnswer(req)));
}
