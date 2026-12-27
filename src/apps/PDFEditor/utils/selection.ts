import { type PageContent, type Selection } from '../store/PDFApp';
import { type Annotation } from '../types/Annotation';
import { type FormField } from '../types/FormField';
import { type Frame, type Point } from '../types/Geometry';
import { type PageObject } from '../types/PageObject';
import { getDistance, mergeFrames, toFrame } from './frames';

export type Item =
  | { annotation: Annotation; frame: Frame; type: 'annotations' }
  | { field: FormField; frame: Frame; type: 'fields' }
  | { frame: Frame; object: PageObject; type: 'objects' };

type FieldItem = Extract<Item, { type: 'fields' }>;

const MARKS = new Set(['highlight', 'strikeout', 'underline']);

/** They stay on the text that they were put on. */
export function canMove(item: Item): boolean {
  return (
    item.type !== 'annotations' ||
    (!item.annotation.isLocked && !MARKS.has(item.annotation.type))
  );
}

export function canResize(item: Item): boolean {
  return (
    canMove(item) &&
    (item.type !== 'annotations' ||
      !['note', 'other'].includes(item.annotation.type))
  );
}

/** The nearest one first, then the smallest one. */
export function findField(
  { fields }: PageContent,
  point: Point,
  margin: number,
): FieldItem | undefined {
  return fields
    .map(toFieldItem)
    .filter(({ frame }) => getDistance(frame, point) <= margin)
    .toSorted(
      ({ frame: a }, { frame: b }) =>
        getDistance(a, point) - getDistance(b, point) ||
        a.height * a.width - b.height * b.width,
    )
    .at(0);
}

/** What is under a point: the annotations first unless a text is wanted, then the texts, then the smallest thing. */
export function findItem(
  { annotations, objects }: PageContent,
  point: Point,
  margin: number,
  isTextFirst = false,
): Item | undefined {
  const getArea = ({ frame }: Item) =>
    Math.max(frame.width, margin) * Math.max(frame.height, margin);
  /** The last ones are in front of the others. */
  const findUnder = (items: Item[], getOrder: (item: Item) => number) =>
    items
      .filter((item) => getItemDistance(item) <= margin)
      .toReversed()
      .toSorted((a, b) => getOrder(a) - getOrder(b))
      .at(0);
  const getItemDistance = (item: Item) =>
    isEmptyShape(item)
      ? getOutlineDistance(item.annotation, point)
      : getDistance(item.frame, point);
  const findText = () =>
    findUnder(
      objects.filter(({ type }) => type === 'text').map(toObjectItem),
      getItemDistance,
    );

  return (
    (isTextFirst ? findText() : undefined) ??
    findUnder(annotations.map(toItem), getItemDistance) ??
    findText() ??
    findUnder(objects.map(toObjectItem), getArea)
  );
}

/** In the page, among what is of the same type. */
export function getId(item: Item): number | string {
  switch (item.type) {
    case 'annotations':
      return item.annotation.id;
    case 'fields':
      return item.field.widgetId;
    default:
      return item.object.id;
  }
}

export function getSelectedItems(
  content: PageContent | undefined,
  selection: Selection | undefined,
): Item[] {
  if (!content || !selection) {
    return [];
  }
  const items: Record<Selection['type'], () => Item[]> = {
    annotations: () => content.annotations.map(toItem),
    fields: () => content.fields.map(toFieldItem),
    objects: () => content.objects.map(toObjectItem),
  };
  const ids: (number | string)[] = selection.ids;

  return items[selection.type]().filter((item) => ids.includes(getId(item)));
}

/** Around all that is selected on the page. */
export function getSelectionFrame(items: Item[]): Frame | undefined {
  return items.length > 0
    ? mergeFrames(items.map(({ frame }) => frame))
    : undefined;
}

/** Would be deformed if its width and height did not change together. */
export function hasRatio(item: Item): boolean {
  switch (item.type) {
    case 'annotations':
      return item.annotation.type === 'signature';
    case 'fields':
      return 'isChecked' in item.field;
    default:
      return item.object.type === 'text';
  }
}

export function isSelected(
  selection: Selection | undefined,
  pageId: number,
  item: Item,
): boolean {
  return (
    selection?.pageId === pageId &&
    selection.type === item.type &&
    (selection.ids as (number | string)[]).includes(getId(item))
  );
}

/** To the line of a rectangle or of an ellipse, from both sides. */
function getOutlineDistance(
  { box, lineWidth, type }: Annotation,
  { x, y }: Point,
): number {
  const halfHeight = box.height / 2;
  const halfWidth = box.width / 2;
  const dx = Math.abs(x - box.x - halfWidth);
  const dy = Math.abs(y - box.y - halfHeight);
  const outside = getDistance(toFrame(box), { x, y });
  const inside =
    type === 'ellipse'
      ? (1 - Math.hypot(dx / halfWidth, dy / halfHeight)) *
        Math.min(halfHeight, halfWidth)
      : Math.min(halfWidth - dx, halfHeight - dy);

  return outside > 0 ? outside : Math.max(Math.abs(inside) - lineWidth, 0);
}

/** What is inside is not a part of it. */
function isEmptyShape(
  item: Item,
): item is Extract<Item, { type: 'annotations' }> {
  return (
    item.type === 'annotations' &&
    ['ellipse', 'rectangle'].includes(item.annotation.type) &&
    item.annotation.fillColor === undefined
  );
}

function toFieldItem(field: FormField): FieldItem {
  return { field, frame: toFrame(field.box), type: 'fields' };
}

function toItem(annotation: Annotation): Item {
  return {
    annotation,
    frame: toFrame(annotation.box),
    type: 'annotations',
  };
}

function toObjectItem(object: PageObject): Item {
  return { frame: object.frame, object, type: 'objects' };
}
