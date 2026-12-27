import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { keepAppearance } from '../annotations/appearances';
import { FLAG_HIDDEN } from '../annotations/flags';
import { type Rectangle } from '../annotations/readAnnotationBox';
import { getPendingChanges } from '../getPendingChanges';
import { isToggle } from './applyFieldChange';
import { FONT_HELVETICA } from './defaultAppearance';
import { drawField } from './drawField';
import { addFallbackFont } from './fallbackFont';
import { type Field } from './readForm';
import { writeContent } from './setFieldValue';
import { type WidgetStyle, writeWidgetStyle } from './widgetStyle';
import { withForm } from './withForm';

type NewWidget = {
  /** Number of the one that it comes after for the tab key. The last one of the page by default. */
  after?: number;
  /** Value of the field once this place is checked. */
  option: string;
  pageId: PageId;
  rectangle: Rectangle;
  style: WidgetStyle;
};

const ADDING_ERROR = 'The field could not be added.';
const FONT_SIGNS = 13;
const WIDGET = 20;

/** Adds a place to a field, at the end of those of the field that is given back. It shows what the field holds once `swapWidgets` puts it on the page. */
export async function createWidget(
  engine: Engine,
  field: Field,
  { after, option, pageId, rectangle, style }: NewWidget,
): Promise<Field> {
  const {
    document: { handle },
    pdfium,
  } = engine;
  const annotation = pdfium.EPDFPage_CreateAnnotRaw(handle, pageId, WIDGET, 0);

  if (!annotation) {
    throw new Error(ADDING_ERROR);
  }
  const number = pdfium.EPDFAnnot_GetObjectNumber(annotation);
  const newField = {
    ...field,
    checked: [...field.checked, field.values[0] === option],
    widgets: [...field.widgets, { number, option, pageId }],
  };

  try {
    getPendingChanges(engine.document).deletedAnnotations.add(number);
    pdfium.withMemory((allocator) =>
      pdfium.EPDFAnnot_SetRect(annotation, allocator.floats(rectangle)),
    );
    writeWidgetStyle(pdfium, annotation, {
      ...style,
      flags: style.flags | FLAG_HIDDEN,
    });
    if (!style.defaultAppearance) {
      const font = isToggle(field) ? FONT_SIGNS : FONT_HELVETICA;
      pdfium.EPDFAnnot_SetDefaultAppearance(annotation, font, 0, 0, 0, 0);
    }
    keepAppearance(engine, annotation);

    const isAttached = pdfium.withMemory((allocator) =>
      pdfium.EPDFForm_AttachWidget(
        handle,
        field.id,
        number,
        isToggle(field) ? allocator.utf8(option) : 0,
        0,
        0,
      ),
    );

    if (!isAttached) {
      throw new Error(ADDING_ERROR);
    }
  } finally {
    pdfium.FPDFPage_CloseAnnot(annotation);
  }
  followSplit(engine, field);

  if (after !== undefined) {
    moveAfter(engine, pageId, number, after);
  }
  if (isToggle(field)) {
    writeContent(engine, newField, newField);
    return newField;
  }
  const draw = () =>
    drawField(engine, { ...field, widgets: newField.widgets.slice(-1) });

  if (draw().missingLetter) {
    await addFallbackFont(pdfium);
    draw();
  }
  return newField;
}

/** A field that was one object with its only place gives it another number when it gets a second one. */
function followSplit(
  { document, pdfium }: Engine,
  { id, widgets }: Field,
): void {
  const { appearances, splitFields } = getPendingChanges(document);

  if (splitFields.has(id) || !widgets.some(({ number }) => number === id)) {
    return;
  }
  const number = withForm(pdfium, document.handle, (form) =>
    pdfium.EPDFForm_GetFieldWidgetObjNum(
      form,
      pdfium.EPDFForm_GetFieldIndexByObjNum(form, id),
      0,
    ),
  );
  const appearance = appearances.get(id);

  if (number) {
    splitFields.set(id, number);
  }
  if (number && appearance) {
    appearances.set(number, appearance);
  }
}

function moveAfter(
  { document, pdfium }: Engine,
  pageId: PageId,
  number: number,
  after: number,
): void {
  const { splitFields } = getPendingChanges(document);
  const [index, afterIndex] = [number, splitFields.get(after) ?? after].map(
    (item) =>
      pdfium.EPDFPage_GetAnnotIndexByObjectNumberRaw(
        document.handle,
        pageId,
        item,
      ),
  );

  pdfium.withMemory((allocator) =>
    pdfium.EPDFPage_MoveAnnotsRaw(
      document.handle,
      pageId,
      allocator.ints([index]),
      1,
      afterIndex + 1,
    ),
  );
}
