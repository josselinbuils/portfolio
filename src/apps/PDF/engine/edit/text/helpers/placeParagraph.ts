import { type TextLine } from '../../../../types/Text';
import { type PlacedParagraph } from './findFollowing';
import { type Paragraph } from './findParagraph';
import { getLetterBox } from './readPlacedItems';

/** On the page, the places of its rows being from `line`. */
export function placeParagraph(
  line: TextLine,
  { end, rows, spacing, start }: Paragraph,
): PlacedParagraph {
  const lastRow = rows[rows.length - 1];
  const x = Math.min(start, rows[0].start);
  const { y } = getLetterBox(line, rows[0]);
  const { height, y: lastY } = getLetterBox(line, lastRow);

  return {
    baseline: line.y + lastRow.baseline,
    box: { height: lastY + height - y, width: end - x, x: line.x + x, y },
    kind: rows.length === 1 ? 'line' : undefined,
    size: lastRow.size,
    spacing,
  };
}
