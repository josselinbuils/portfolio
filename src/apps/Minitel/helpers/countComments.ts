import { type MinitelThread } from '../interfaces/MinitelComment';

/** Counts the comments with their replies, also the ones left out of the answer. */
export function countComments(thread: MinitelThread): number {
  return thread.reduce(
    (count, comment) =>
      count +
      ('count' in comment ? comment.count : 1 + countComments(comment.replies)),
    0,
  );
}
