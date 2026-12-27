import { type StepId } from '../types/Document';
import {
  type FieldChanges,
  type FieldPlaceChanges,
  type FormField,
  type NewField,
  type WidgetId,
} from '../types/FormField';
import { type Box, type Point } from '../types/Geometry';
import { type PageInfo } from '../types/Page';
import { getSelectionFrame } from '../utils/selection';
import { waitForContent } from './contentActions';
import { createStepId } from './createStepId';
import { attempt, checkPermission, showMessage } from './messages';
import { type PDFApp } from './PDFApp';
import { clearSelection, getSelection, select } from './selectionActions';

const BOX_SIZE = { height: 14, width: 14 };
const LINE_SIZE = { height: 20, width: 150 };
/** In points: a higher text has several lines. */
const LINE_HEIGHT_MAX = 36;
/** Between a field and its copy. */
const SPACE = 6;

/** Adds the kind of field that was chosen, then selects it. */
export async function addField(
  app: PDFApp,
  { id: pageId }: PageInfo,
  box: Box,
): Promise<WidgetId | undefined> {
  return attempt(app, async () => {
    const { field } = app.getState().styles;

    checkPermission(app, 'canEdit');
    const id = await app.engine.addField(pageId, {
      ...field,
      box,
      isMultiline: field.type === 'text' && box.height > LINE_HEIGHT_MAX,
    });
    const newField = (await app.engine.getFields(pageId)).find(
      ({ widgetId }) => widgetId === id,
    );

    if (newField?.type === 'radio') {
      setNewField(app, { group: newField.name });
    }
    app.setState({ popover: 'more', tool: 'select' });
    select(app, { ids: [id], pageId, type: 'fields' });
    showMessage(app, 'Click the field to fill it in, or drag it to move it.');
    return id;
  });
}

/** In the middle of what is on screen. */
export function addFieldOnScreen(app: PDFApp): void {
  const { box, pageId } = app.viewer.current?.getVisibleArea() ?? {};
  const page = app.getState().pages.find(({ id }) => id === pageId);

  if (box && page) {
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    void addField(app, page, getNewFieldBox(app, page, middle));
  }
}

/** Changes the properties that the places of a field share, and what is drawn in each one. */
export async function changeFields(
  app: PDFApp,
  changes: FieldChanges,
  stepId: StepId = createStepId(),
): Promise<void> {
  const { selection } = app.getState();

  if (selection?.type === 'fields') {
    await attempt(app, async () => {
      checkPermission(app, 'canEdit');

      for (const id of selection.ids) {
        await app.engine.changeField(selection.pageId, id, changes, stepId);
      }
    });
  }
}

/** Below the selected fields, or beside them at the end of the page. */
export async function duplicateFields(app: PDFApp): Promise<void> {
  const { pages, selection } = app.getState();
  const page = pages.find(({ id }) => id === selection?.pageId);
  const frame = getSelectionFrame(getSelection(app));

  if (selection?.type !== 'fields' || !frame || !page) {
    return;
  }
  const { height, width, y } = frame;
  const isBelow = y + 2 * height + SPACE <= page.height;

  await attempt(app, async () => {
    checkPermission(app, 'canEdit');
    const ids = await app.engine.duplicateFields(page.id, selection.ids, {
      x: isBelow ? 0 : width + SPACE,
      y: isBelow ? height + SPACE : 0,
    });
    select(app, { ids, pageId: page.id, type: 'fields' });
  });
}

/** Leaves the arrangement of a field to type in it, check it or open its list. */
export function fillField(
  app: PDFApp,
  { isReadOnly, widgetId }: FormField,
): void {
  const element = app.viewer.current?.element.querySelector<HTMLElement>(
    `[data-widget="${widgetId}"]`,
  );

  clearSelection(app);
  app.setState({ message: undefined, tool: 'select' });

  if (isReadOnly) {
    showMessage(app, 'This field can only be read.');
  }
  element?.focus();

  if (element?.matches('button, [type=checkbox], [type=radio]')) {
    element.click();
  } else if (element instanceof HTMLSelectElement && !element.multiple) {
    element.showPicker();
  }
}

/** A new field of the usual size, at a point of the page. */
export function getNewFieldBox(
  { getState }: PDFApp,
  page: PageInfo,
  { x, y }: Point,
): Box {
  const { type } = getState().styles.field;
  const isLine = type === 'choice' || type === 'text';
  const { height, width } = isLine ? LINE_SIZE : BOX_SIZE;
  const keepInside = (start: number, size: number, end: number) =>
    Math.max(Math.min(start, end - size), 0);

  return {
    height,
    width,
    x: keepInside(isLine ? x : x - width / 2, width, page.width),
    y: keepInside(y - height / 2, height, page.height),
  };
}

/** Changes the selected places, that then have other identifiers. */
export async function replaceFields(
  app: PDFApp,
  changes: FieldPlaceChanges,
): Promise<void> {
  const { selection } = app.getState();

  if (selection?.type !== 'fields') {
    return;
  }
  const { ids, pageId } = selection;
  const stepId = createStepId();
  const newIds: WidgetId[] = [];
  const setIds = (selectedIds: WidgetId[]) =>
    app.setState((state) =>
      state.selection?.type === 'fields' &&
      state.selection.ids.some((id) => ids.includes(id))
        ? { selection: { ids: selectedIds, pageId, type: 'fields' } }
        : {},
    );

  await attempt(app, async () => {
    checkPermission(app, 'canEdit');

    for (const id of ids) {
      newIds.push(await app.engine.replaceField(pageId, id, changes, stepId));
      // The page shows the previous ones until it is read again
      setIds([...ids, ...newIds]);
    }
  });
  await waitForContent(app, pageId);
  setIds([...newIds, ...ids.slice(newIds.length)]);
}

/** Of the next field to add. */
export function setNewField(
  app: PDFApp,
  changes: Partial<Pick<NewField, 'group' | 'type'>>,
): void {
  app.setState(({ styles }) => ({
    styles: { ...styles, field: { ...styles.field, ...changes } },
  }));
}
