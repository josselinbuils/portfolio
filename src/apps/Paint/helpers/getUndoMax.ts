import { UNDO_MAX, UNDO_MAX_BYTES } from '../constants';

/** Number of undo steps to keep, each being a copy of the image. */
export function getUndoMax(imageBytes: number): number {
  return Math.max(
    1,
    Math.min(UNDO_MAX, Math.floor(UNDO_MAX_BYTES / imageBytes)),
  );
}
