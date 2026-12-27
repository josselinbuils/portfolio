import { type Box } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';

export function groupAreas(
  areas: { box: Box; pageId: PageId }[],
): { boxes: Box[]; pageId: PageId }[] {
  const boxes = new Map<PageId, Box[]>();

  for (const { box, pageId } of areas) {
    boxes.set(pageId, [...(boxes.get(pageId) ?? []), box]);
  }
  return [...boxes].map(([pageId, pageBoxes]) => ({
    boxes: pageBoxes,
    pageId,
  }));
}
