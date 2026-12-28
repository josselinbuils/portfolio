import { type MinitelComment } from '../../../interfaces/MinitelComment';
import { formatSince } from '../../utils/formatSince';
import { type HackerNewsComment } from './fetchHackerNews';
import { htmlToText } from './htmlToText';

const DEPTH_MAX = 10;
const REMOVED = '[deleted]';

/**
 * Formats the comments with their replies, in the order of the site when it is given. The
 * deepest replies stay next to each other. A removed comment only stays above its replies.
 */
export function formatComments(
  comments: HackerNewsComment[],
  orderedIds: number[] = [],
  depth = 0,
): MinitelComment[] {
  const getRank = ({ id }: HackerNewsComment) => {
    const rank = orderedIds.indexOf(id);
    return rank < 0 ? orderedIds.length : rank;
  };

  return comments
    .toSorted((a, b) => getRank(a) - getRank(b))
    .flatMap(({ author, children, created_at_i, id, text }) => {
      const replies = formatComments(
        children,
        [],
        Math.min(depth + 1, DEPTH_MAX),
      );
      const isDeepest = depth === DEPTH_MAX;

      return text || replies.length > 0
        ? [
            {
              author: author ?? REMOVED,
              id: String(id),
              replies: isDeepest ? [] : replies,
              since: formatSince(created_at_i),
              text: htmlToText(text ?? REMOVED),
            },
            ...(isDeepest ? replies : []),
          ]
        : [];
    });
}
