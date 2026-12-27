import { type TextLine } from '../../../../types/Text';
import { getFrameBox } from '../../../core/geometry';
import { type LoadedPage } from '../../../core/LoadedPage';

/** Whether a part of a text is not on its page. */
export function isPastEdge({ box }: LoadedPage, lines: TextLine[]): boolean {
  return lines.some((line) => {
    const { height, width, x, y } = getFrameBox(line);

    return (
      line.letters.length > 0 &&
      (x < 0 || y < 0 || x + width > box.width || y + height > box.height)
    );
  });
}
