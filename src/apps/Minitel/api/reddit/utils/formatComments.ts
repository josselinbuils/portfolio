import { type MinitelComment } from '../../../interfaces/MinitelComment';
import { formatSince } from '../../utils/formatSince';
import { type RedditApiComment, type RedditListing } from './RedditListing';
import { toPlainText } from './toPlainText';

const REMOVED = ['', '[deleted]', '[removed]'];

/**
 * Lists the comments, each followed by its replies. A removed or empty comment only stays
 * above its replies.
 */
export function formatComments({
  data: { children },
}: RedditListing<RedditApiComment>): MinitelComment[] {
  return children.flatMap(({ data: comment }) => {
    const { author, body, created_utc, depth, id, replies, score } = comment;

    // The links to more comments have no body
    if (body === undefined || comment.stickied) {
      return [];
    }
    const text = toPlainText(body);

    return [
      ...(REMOVED.includes(text) && !replies
        ? []
        : [
            {
              author: `u/${author}`,
              depth,
              id,
              score,
              since: formatSince(created_utc),
              text,
            },
          ]),
      ...(replies ? formatComments(replies) : []),
    ];
  });
}
