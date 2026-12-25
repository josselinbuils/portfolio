import { type Request } from 'express';

import { type MinitelPost } from '../../interfaces/MinitelPost';
import { type ListFilter } from '../../sites';
import { fetchReddit } from './utils/fetchReddit';
import { formatPosts } from './utils/formatPosts';
import { type RedditApiPost, type RedditListing } from './utils/RedditListing';

export async function getRedditPosts(
  req: Request,
  filter: ListFilter,
): Promise<MinitelPost[]> {
  const subreddit = encodeURIComponent(req.params.subreddit as string);

  return formatPosts(
    await fetchReddit<RedditListing<RedditApiPost>>(
      `/r/${subreddit}/${filter}`,
      { limit: '99', ...(filter === 'top' && { t: 'all' }) },
    ),
  );
}
