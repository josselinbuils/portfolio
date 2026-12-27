import { type TextLine } from '../../../types/Text';
import {
  getCaretFrame,
  getLineRange,
  getNearestLetterIndex,
  toTextOffset,
  toTextPlace,
} from '../../../utils/textPlaces';

/** Where a key takes the caret in a paragraph, whose lines are a single one for the field. Nothing if the field does it by itself. */
export function getMovedOffset(
  lines: TextLine[],
  offset: number,
  {
    altKey,
    ctrlKey,
    key,
    metaKey,
  }: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'key' | 'metaKey'>,
): number | undefined {
  const { lineIndex } = toTextPlace(lines, offset);
  const { end, start } = getLineRange(lines, lineIndex);

  if (altKey || ctrlKey) {
    return undefined;
  }
  if (key === 'Home' || (metaKey && key === 'ArrowLeft')) {
    return start;
  }
  if (key === 'End' || (metaKey && key === 'ArrowRight')) {
    return end;
  }
  if (metaKey || (key !== 'ArrowDown' && key !== 'ArrowUp')) {
    return undefined;
  }
  const nextIndex = lineIndex + (key === 'ArrowUp' ? -1 : 1);
  const line = lines.at(nextIndex);

  // Before the first line or after the last one
  if (nextIndex < 0 || !line) {
    return key === 'ArrowUp' ? 0 : end;
  }
  return (
    getLineRange(lines, nextIndex).start +
    toTextOffset(
      line,
      getNearestLetterIndex(line, getCaretFrame(lines, offset)),
    )
  );
}
