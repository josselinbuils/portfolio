import { type MinitelThread } from '../../../interfaces/MinitelComment';
import { formatSince } from '../../utils/formatSince';
import { markdownToText } from './markdownToText';
import { type RedditApiThread } from './RedditListing';

const REMOVED = ['[deleted]', '[removed]'];

/**
 * Formats the comments with their replies. A removed or empty comment only stays above its
 * replies.
 */
export function formatComments(
  { data: { children } }: RedditApiThread,
  parentPath = '',
): MinitelThread {
  return children.flatMap(({ data: comment }): MinitelThread => {
    if ('children' in comment) {
      const { children: ids, count, parent_id: id } = comment;

      // The deepest replies have no ids, they are on the page of their parent
      return ids.length > 0
        ? [{ count, id, ids }]
        : [{ count, id, url: `https://www.reddit.com${parentPath}` }];
    }
    if (comment.stickied) {
      return [];
    }
    const { author, body, created_utc, id, permalink, score } = comment;
    const replies = comment.replies
      ? formatComments(comment.replies, permalink)
      : [];
    const text = markdownToText(body, comment.media_metadata);

    if ((text.length === 0 || REMOVED.includes(body)) && replies.length === 0) {
      return [];
    }
    const since = formatSince(created_utc);

    return [{ author: `u/${author}`, id, replies, score, since, text }];
  });
}
