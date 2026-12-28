import { countComments } from '../../../helpers/countComments';
import {
  type MinitelComment,
  type MinitelThread,
} from '../../../interfaces/MinitelComment';

/** Keeps the first comments, with all their replies. The other ones are read at the url. */
export function limitComments(
  comments: MinitelComment[],
  countMax: number,
  url: string,
): MinitelThread {
  const end = comments.findIndex(
    (_, index) => countComments(comments.slice(0, index)) >= countMax,
  );

  return end < 0
    ? comments
    : [
        ...comments.slice(0, end),
        { count: countComments(comments.slice(end)), id: 'more', url },
      ];
}
