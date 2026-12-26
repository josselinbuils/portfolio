import { type Request } from 'express';

import { type MinitelPost } from '../../interfaces/MinitelPost';
import { getWords } from '../utils/getWords';
import { fetchReddit } from './utils/fetchReddit';
import { formatPosts } from './utils/formatPosts';
import { type RedditApiPost, type RedditListing } from './utils/RedditListing';

export async function searchRedditPosts(req: Request): Promise<MinitelPost[]> {
  return formatPosts(
    await fetchReddit<RedditListing<RedditApiPost>>('/search', {
      limit: '99',
      q: getWords(req),
      type: 'link',
    }),
  );
}
