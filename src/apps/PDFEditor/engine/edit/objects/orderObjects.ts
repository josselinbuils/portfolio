import { type ObjectPlace } from '../../../types/PageObject';
import { type PageObjectHandle } from '../../core/handles';
import { getBounds } from '../content/getBounds';
import { type PageContent } from '../content/PageContent';

/** The new list of the objects of a page, once some of them are brought forward or sent back. */
export function orderObjects(
  { pdfium }: PageContent,
  objects: PageObjectHandle[],
  selected: PageObjectHandle[],
  place: ObjectPlace,
): PageObjectHandle[] {
  const isSelected = new Set(selected);
  const others = objects.filter((object) => !isSelected.has(object));
  const isTouching = (object: PageObjectHandle) => {
    const box = getBounds(pdfium, object);

    return selected.some((other) => {
      const { bottom, left, right, top } = getBounds(pdfium, other);

      return (
        box.left < right &&
        left < box.right &&
        box.bottom < top &&
        bottom < box.top
      );
    });
  };
  /** Number of the others that are behind the objects. */
  const getIndex = (): number => {
    switch (place) {
      case 'back': {
        return 0;
      }
      case 'backward': {
        const count = objects.indexOf(selected.at(-1)!) - selected.length + 1;
        const index = others.slice(0, count).findLastIndex(isTouching);

        return index === -1 ? count : index;
      }
      case 'forward': {
        const start = objects.indexOf(selected[0]);
        const index = others.slice(start).findIndex(isTouching);

        return index === -1 ? start : start + index + 1;
      }
      case 'front': {
        return others.length;
      }
    }
  };

  return others.toSpliced(getIndex(), 0, ...selected);
}
