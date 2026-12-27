import { type StepId } from '../../../types/Document';
import { type FieldChanges, type WidgetId } from '../../../types/FormField';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import {
  readAnnotationText,
  writeAnnotationText,
} from '../annotations/annotationProperties';
import { FLAG_NO_ROTATE } from '../annotations/flags';
import { getRectangle } from '../annotations/getRectangle';
import { openAnnotation } from '../annotations/openAnnotation';
import {
  readAnnotationBox,
  readRectangle,
  type Rectangle,
} from '../annotations/readAnnotationBox';
import { applyFieldChange } from './applyFieldChange';
import { getDefaultAppearance } from './defaultAppearance';
import { FLAG_MULTILINE } from './fieldFlags';
import { findWidget } from './findWidget';
import { getChangedField } from './getChangedField';
import { getFieldPages } from './mapWidgets';
import { type Field } from './readForm';
import { writeField } from './writeField';

type Place = {
  defaultAppearance: string;
  rectangle: Rectangle;
};

/** In points: less is only rounding. */
const SIZE_TOLERANCE = 0.01;

/** The place and the size of the text are those of one place, the rest is shared by all the places of the field. */
export async function changeField(
  engine: Engine,
  pageId: PageId,
  id: WidgetId,
  { box: newBox, fontSize, ...changes }: FieldChanges,
  stepId?: StepId,
): Promise<void> {
  const { document, pdfium } = engine;
  const { field, state, widget } = findWidget(
    engine,
    pageId,
    id,
    (annotation) => {
      const place: Place = {
        defaultAppearance: readAnnotationText(pdfium, annotation, 'DA'),
        rectangle: readRectangle(pdfium, annotation),
      };
      const box = readAnnotationBox(engine, pageId, annotation);
      const isUpright =
        (pdfium.FPDFAnnot_GetFlags(annotation) & FLAG_NO_ROTATE) !== 0;

      return {
        isRedrawn:
          fontSize !== undefined ||
          (newBox !== undefined &&
            (Math.abs(newBox.width - box.width) > SIZE_TOLERANCE ||
              Math.abs(newBox.height - box.height) > SIZE_TOLERANCE)),
        newPlace: {
          defaultAppearance:
            fontSize === undefined
              ? place.defaultAppearance
              : getDefaultAppearance(pdfium, annotation, fontSize),
          rectangle: newBox
            ? getRectangle(
                document.getPageGeometry(pageId).matrix,
                newBox,
                isUpright,
              )
            : place.rectangle,
        },
        place,
      };
    },
  );
  const newField = getChangedField(field, changes);

  const write = (from: Field, to: Field, place: Place) => {
    writeField(engine, to, from);
    openAnnotation(engine, pageId, id, (annotation) => {
      pdfium.withMemory((allocator) =>
        pdfium.EPDFAnnot_SetRect(annotation, allocator.floats(place.rectangle)),
      );
      writeAnnotationText(pdfium, annotation, 'DA', place.defaultAppearance);
    });
  };

  await applyFieldChange(
    engine,
    { ...field, widgets: getRedrawnWidgets() },
    {
      error: 'This field does not tell its font: it can only be moved.',
      pages: getFieldPages([field]),
      redo: () => write(field, newField, state.newPlace),
      undo: () => write(newField, field, state.place),
    },
    stepId,
  );

  /** The other kinds have a picture, that takes the size of the box. */
  function getRedrawnWidgets(): Field['widgets'] {
    if (field.type !== 'choice' && field.type !== 'text') {
      return [];
    }
    const isContentRedrawn =
      newField.options !== field.options ||
      newField.values !== field.values ||
      (newField.flags & FLAG_MULTILINE) !== (field.flags & FLAG_MULTILINE);

    return isContentRedrawn ? field.widgets : state.isRedrawn ? [widget] : [];
  }
}
