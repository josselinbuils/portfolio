import { multiply } from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { createText } from './createText';
import { type PageContent } from './PageContent';
import { type PageText } from './readPageText';

/** Creates an object that draws a part of a text, at the same place. */
export function cutText(
  content: PageContent,
  { objects }: PageText,
  source: PageObjectHandle,
  { end, start }: { end: number; start: number },
  look = source,
): PageObjectHandle {
  const { codes, matrix, positions, size } = objects.get(source)!;
  const origin = positions[start];

  return createText(content, {
    codes: codes.slice(start, end),
    look,
    matrix: multiply([1, 0, 0, 1, origin, 0], matrix),
    positions: positions.slice(start, end).map((position) => position - origin),
    size,
  });
}
