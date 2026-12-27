import { type PageId } from '../types/Page';
import { type TextLine } from '../types/Text';
import { getId, getSelectedItems, type Item } from '../utils/selection';
import { getLinesText } from '../utils/textPlaces';
import { waitForContent } from './contentActions';
import { type PDFApp, type Selection } from './PDFApp';
import { startTyping, type TypingStart } from './typingActions';

export function clearSelection({ getState, setState, viewer }: PDFApp): void {
  if (getState().selection) {
    // Otherwise the field of the text keeps the keys
    viewer.current?.focus();
    setState({ move: undefined, selection: undefined, textLook: undefined });
  }
}

/** Selects the next or the previous thing of the page, or the first one. The fields are apart, as they are filled in. */
export function cycleSelection(app: PDFApp, step: number): void {
  const { contents, currentIndex, pages, selection, tool } = app.getState();
  const pageId = selection?.pageId ?? pages[currentIndex].id;
  const content = contents[pageId];

  if (!content) {
    return;
  }
  const isOnFields = tool === 'field' || selection?.type === 'fields';
  const contentItems: Selection[] = [
    ...content.objects.map(({ id }) => ({
      ids: [id],
      pageId,
      type: 'objects' as const,
    })),
    ...content.annotations.map(({ id }) => ({
      ids: [id],
      pageId,
      type: 'annotations' as const,
    })),
  ];
  const items: Selection[] = isOnFields
    ? content.fields.map(({ widgetId }) => ({
        ids: [widgetId],
        pageId,
        type: 'fields',
      }))
    : contentItems;
  const index = items.findIndex(({ ids }) => ids[0] === selection?.ids[0]);

  if (items.length > 0) {
    select(
      app,
      items[index === -1 ? 0 : (index + step + items.length) % items.length],
    );
  }
}

/** Edits what is selected if it is a text. */
export async function editSelectedText(
  app: PDFApp,
  start?: TypingStart,
): Promise<boolean> {
  const { getState, typingField, typingStart } = app;
  const { selection } = getState();

  if (getSelectedLines(app).length > 0 && selection?.type === 'objects') {
    await startTyping(app, selection.pageId, selection.ids[0], start);
  }
  if (!getState().typing && !typingStart.current && typingField.current) {
    typingField.current.value = getLinesText(getSelectedLines(app));
  }
  return getState().typing !== undefined;
}

/** Of the text that is selected alone. */
export function getSelectedLines({
  getState,
}: Pick<PDFApp, 'getState'>): TextLine[] {
  const { contents, selection } = getState();

  if (selection?.type !== 'objects' || selection.ids.length !== 1) {
    return [];
  }
  const content = contents[selection.pageId];
  const object = content?.objects.find(({ id }) => id === selection.ids[0]);

  return object?.type === 'text' && content
    ? content.lines.filter(({ id }) => object.lineIds.includes(id))
    : [];
}

export function getSelection({ getState }: Pick<PDFApp, 'getState'>): Item[] {
  const { contents, selection } = getState();

  return selection
    ? getSelectedItems(contents[selection.pageId], selection)
    : [];
}

export function select(app: PDFApp, selection: Selection): void {
  app.setState({ move: undefined, selection, textLook: undefined });
  focusSelection(app);
  void readTextLook(app, selection);
}

/** Adds an item to the selection of its page, or takes it out of it. */
export function toggleSelection(
  app: PDFApp,
  pageId: PageId,
  { ids: [id], type }: Selection,
): void {
  const { selection } = app.getState();

  if (selection?.pageId !== pageId || selection.type !== type) {
    select(app, { ids: [id], pageId, type } as Selection);
    return;
  }
  const ids: (number | string)[] = selection.ids;
  const newIds = ids.includes(id)
    ? ids.filter((item) => item !== id)
    : [...ids, id];

  if (newIds.length === 0) {
    clearSelection(app);
  } else {
    select(app, { ids: newIds, pageId, type } as Selection);
  }
}

export function toSelection(pageId: PageId, item: Item): Selection {
  return { ids: [getId(item)], pageId, type: item.type } as Selection;
}

/** Once the page of the selected text has changed. */
export async function updateTextLook(app: PDFApp): Promise<void> {
  const { selection, textLook } = app.getState();

  if (selection && textLook) {
    await readTextLook(app, selection);
  }
}

function canType(app: PDFApp): boolean {
  return (
    getSelectedLines(app).length > 0 &&
    app.getState().info?.permissions.canEdit !== false
  );
}

/** The field takes the keys that start to edit the selected text. */
function focusSelection(app: PDFApp): void {
  if (!canType(app)) {
    app.viewer.current?.focus();
    // The keyboard of a phone only opens to edit the text
  } else if (!matchMedia('(pointer: coarse)').matches) {
    app.typingField.current?.focus({ preventScroll: true });
  }
}

/**
 * Gives the font of the selected text to the properties, and the text itself to
 * the field, where typing then starts to change it.
 */
async function readTextLook(app: PDFApp, selection: Selection): Promise<void> {
  const { engine, getState, setState, typingField, typingStart } = app;

  // The field is the one of the text being typed
  if (!canType(app) || typingStart.current || getState().typing) {
    return;
  }
  const field = typingField.current;
  const text = getLinesText(getSelectedLines(app));

  if (field) {
    field.value = text;
    field.setSelectionRange(text.length, text.length);
  }
  await waitForContent(app, selection.pageId);
  const lineId = getSelectedLines(app).at(0)?.id;

  if (
    lineId === undefined ||
    getState().selection !== selection ||
    getState().typing
  ) {
    return;
  }
  // Both at once, so that no other text is started in between
  const [look] = await Promise.allSettled([
    engine.startTextEdit(selection.pageId, lineId, { isAlone: true }),
    engine.finishTextEdit(),
  ]);

  if (getState().selection !== selection || getState().typing) {
    return;
  }
  if (look.status === 'rejected') {
    setState({ textLook: { error: (look.reason as Error).message } });
    return;
  }
  const { canBreak, fontName, lines: rows, style } = look.value;

  // The page does not have the empty rows
  if (field?.value === text) {
    field.value = getLinesText(rows);
  }
  setState({ textLook: { canBreak, fontName, style } });
}
