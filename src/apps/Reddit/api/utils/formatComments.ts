import { type RedditComment } from '../../interfaces/RedditComment';
import { formatSince } from './formatSince';
import { type RedditApiComment, type RedditListing } from './RedditListing';
import { toPlainText } from './toPlainText';

const REMOVED = ['[deleted]', '[removed]'];

/**
 * Lists the comments, each followed by its replies. A removed comment only stays
 * above its replies.
 */
export function formatComments({
  data: { children },
}: RedditListing<RedditApiComment>): RedditComment[] {
  return children.flatMap(({ data: comment }) => {
    const { author, body, created_utc, depth, replies, score } = comment;

    // The links to more comments have no body
    if (body === undefined || comment.stickied) {
      return [];
    }
    return [
      ...(REMOVED.includes(body) && !replies
        ? []
        : [
            {
              author: `u/${author}`,
              depth,
              score,
              since: formatSince(created_utc),
              text: toPlainText(body),
            },
          ]),
      ...(replies ? formatComments(replies) : []),
    ];
  });
}
