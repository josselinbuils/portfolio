import { type WidgetId } from '../../../types/FormField';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type AnnotationHandle } from '../../core/handles';
import { FLAG_LOCKED } from '../annotations/flags';
import { openAnnotation } from '../annotations/openAnnotation';
import { getPendingChanges } from '../getPendingChanges';
import { type Field, readForm, type Widget } from './readForm';

/** A place of a page where a field can be changed, with the field and what `read` gives. */
export function findWidget<Result>(
  engine: Engine,
  pageId: PageId,
  id: WidgetId,
  read: (annotation: AnnotationHandle) => Result,
): { field: Field; state: Result; widget: Widget } {
  const { document, pdfium } = engine;
  const number = getPendingChanges(document).splitFields.get(id) ?? id;
  const isWidget = (widget: Widget) => widget.number === number;
  const field = readForm(engine).find(({ widgets }) => widgets.some(isWidget));
  const widget = field?.widgets.find(isWidget);

  if (!field || !widget) {
    throw new Error('This field is not in the document any more.');
  }
  const state = openAnnotation(engine, pageId, number, (annotation) => {
    if (pdfium.FPDFAnnot_GetFlags(annotation) & FLAG_LOCKED) {
      throw new Error('This field is locked by its author.');
    }
    return read(annotation);
  });

  return { field, state, widget };
}
