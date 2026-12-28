import { countComments } from '../../../../../helpers/countComments';
import {
  type MinitelThread,
  type MoreComments,
} from '../../../../../interfaces/MinitelComment';
import { MORE_COMMENTS_MAX } from '../../../../../sites';

/** Adds to the first comments of some ids the ones that are still left out. */
export function addLeftComments(
  answer: MinitelThread,
  { count, id, ids = [] }: MoreComments,
): MinitelThread {
  const comments = answer.filter((comment) => !('count' in comment));
  const leftIds = [
    // The site does not always give all that it is asked for
    ...answer.flatMap((comment) => ('count' in comment && comment.ids) || []),
    ...ids.slice(MORE_COMMENTS_MAX),
  ];

  if (leftIds.length === 0) {
    return comments;
  }
  const leftCount = Math.max(count - countComments(comments), leftIds.length);

  return [...comments, { count: leftCount, id, ids: leftIds }];
}
