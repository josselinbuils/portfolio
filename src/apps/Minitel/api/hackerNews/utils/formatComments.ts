import { type MinitelComment } from '../../../interfaces/MinitelComment';
import { formatSince } from '../../utils/formatSince';
import { type HackerNewsComment } from './fetchHackerNews';
import { htmlToText } from './htmlToText';

const DEPTH_MAX = 4;
const REMOVED = '[deleted]';

/**
 * Lists the comments, each followed by its replies, in the order of the site when it is
 * given. A removed comment only stays above its replies.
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
      const replies =
        depth < DEPTH_MAX ? formatComments(children, [], depth + 1) : [];

      return text || replies.length > 0
        ? [
            {
              author: author ?? REMOVED,
              depth,
              id: String(id),
              since: formatSince(created_at_i),
              text: htmlToText(text ?? REMOVED),
            },
            ...replies,
          ]
        : [];
    });
}
