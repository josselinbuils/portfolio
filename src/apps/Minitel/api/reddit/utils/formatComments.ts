import { type MinitelComment } from '../../../interfaces/MinitelComment';
import { formatSince } from '../../utils/formatSince';
import { markdownToText } from './markdownToText';
import { type RedditApiComment, type RedditListing } from './RedditListing';

const REMOVED = ['[deleted]', '[removed]'];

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
    const text = markdownToText(body, comment.media_metadata);
    const isRemoved = text.length === 0 || REMOVED.includes(body);

    return [
      ...(isRemoved && !replies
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
