import { type WidgetId } from '../../../types/FormField';
import { type Point } from '../../../types/Geometry';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { getRectangle } from '../annotations/getRectangle';
import { readAnnotationBox } from '../annotations/readAnnotationBox';
import { isToggle } from './applyFieldChange';
import { checkOption } from './checkOption';
import { createField } from './createField';
import { createWidget } from './createWidget';
import { findWidget } from './findWidget';
import { getFittedContent } from './getChangedField';
import { getFreeName } from './getFreeName';
import { type Field, readForm } from './readForm';
import { swapWidgets } from './swapWidgets';
import { readWidgetStyle } from './widgetStyle';

/**
 * Copies fields with their default value, at some distance, and gives the
 * copies. Each copy gets a free name, except a choice button without the rest
 * of its group, that stays in it with a free value.
 */
export async function duplicateFields(
  engine: Engine,
  pageId: PageId,
  ids: WidgetId[],
  distance: Point,
): Promise<WidgetId[]> {
  const { document, pdfium } = engine;
  const { matrix } = document.getPageGeometry(pageId);
  const places = Map.groupBy(
    ids.map((id) =>
      findWidget(engine, pageId, id, (annotation) => {
        const box = readAnnotationBox(engine, pageId, annotation);
        const { x, y } = distance;

        return {
          rectangle: getRectangle(matrix, {
            ...box,
            x: box.x + x,
            y: box.y + y,
          }),
          style: readWidgetStyle(pdfium, annotation),
        };
      }),
    ),
    ({ field }) => field,
  );
  const names = readForm(engine).map(({ name }) => name);
  const newFields: Field[] = [];
  const shown: number[] = [];

  for (const [field, widgets] of places) {
    const isJoined =
      field.type === 'radio' &&
      (widgets.length === 1 || widgets.length < field.widgets.length);

    if (isToggle(field)) {
      widgets.forEach(({ widget }) => checkOption(widget.option));
    }
    let newField = isJoined
      ? field
      : createField(engine, {
          ...field,
          ...getFittedContent(field, field.defaultContent.values),
          name: getFreeName(field.name, names),
        });

    if (!isJoined) {
      names.push(newField.name);
      newFields.push(newField);
    }
    for (const { state, widget } of widgets) {
      const options = newField.widgets.map(({ option }) => option);

      newField = await createWidget(engine, newField, {
        ...state,
        option: isJoined ? getFreeName(widget.option, options) : widget.option,
        pageId,
      });
      shown.push(newField.widgets[newField.widgets.length - 1].number);
    }
  }
  swapWidgets(engine, pageId, { namedFields: newFields, shown });
  return shown;
}
