import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

import { type RedditPost } from '../../interfaces/RedditPost';
import { type RedditApiPost, type RedditListing } from './RedditListing';

dayjs.extend(relativeTime);

export function formatPosts(
  listing: RedditListing<RedditApiPost>,
): RedditPost[] {
  return listing.data.children.map(({ data: post }) => ({
    author: `u/${post.author}`,
    numComments: post.num_comments,
    permalink: post.permalink,
    preview: post.preview?.images[0],
    score: post.score,
    since: dayjs(post.created_utc * 1000).fromNow(),
    stickied: post.stickied,
    subreddit: post.subreddit_name_prefixed,
    title: post.title,
  }));
}
