import { type Request } from 'express';

import { type Subreddit } from '../interfaces/Subreddit';
import { fetchReddit } from './utils/fetchReddit';
import { type RedditApiSubreddit } from './utils/RedditListing';

export async function getSubreddit(req: Request): Promise<Subreddit> {
  const subreddit = encodeURIComponent(req.params.subreddit as string);
  const { data } = await fetchReddit<{ data: RedditApiSubreddit }>(
    `/r/${subreddit}/about`,
  );

  return {
    iconSrc: data.icon_img || undefined,
  };
}
