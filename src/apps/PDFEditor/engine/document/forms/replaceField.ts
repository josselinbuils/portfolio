import { type StepId } from '../../../types/Document';
import {
  type FieldPlaceChanges,
  type WidgetId,
} from '../../../types/FormField';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { readRectangle } from '../annotations/readAnnotationBox';
import { isToggle } from './applyFieldChange';
import { checkOption } from './checkOption';
import { createField } from './createField';
import { createWidget } from './createWidget';
import { FLAG_COMBO_BOX } from './fieldFlags';
import { findWidget } from './findWidget';
import { getFieldWithout } from './getFieldWithout';
import { getFreeName } from './getFreeName';
import { getFieldPages } from './mapWidgets';
import { type Field, readForm, removeWidgets } from './readForm';
import { NAME_ERROR } from './renameField';
import { swapWidgets } from './swapWidgets';
import { BORDER_COLOR, readWidgetStyle } from './widgetStyle';

/** Changes what a place of a field does not share with the others, and gives its identifier, that can be another one. */
export async function replaceField(
  engine: Engine,
  pageId: PageId,
  id: WidgetId,
  changes: FieldPlaceChanges,
  stepId?: StepId,
): Promise<WidgetId> {
  const { pdfium } = engine;
  const { field, state, widget } = findWidget(
    engine,
    pageId,
    id,
    (annotation) => ({
      rectangle: readRectangle(pdfium, annotation),
      style: readWidgetStyle(pdfium, annotation),
    }),
  );
  const { hasBorder } = changes;
  const name = changes.name?.trim() ?? field.name;
  const isSameField = name === field.name;
  const otherField = isSameField ? undefined : findField(engine, field, name);

  if (
    !isSameField &&
    !otherField &&
    field.widgets.length === 1 &&
    getParentName(name) === getParentName(field.name)
  ) {
    swapWidgets(engine, pageId, { namedFields: [{ ...field, name }] }, stepId);
    return widget.number;
  }
  if (field.type === 'button' || field.type === 'signature') {
    throw new Error(
      'This kind of field can only be moved, resized, renamed or deleted.',
    );
  }
  const option = getOption(
    otherField ?? removeWidgets(field, (item) => item === widget),
    changes.option?.trim() ?? widget.option,
    !otherField,
  );
  const target =
    otherField ??
    (isSameField
      ? field
      : createField(engine, {
          ...(isToggle(field)
            ? getFieldWithout(
                field,
                field.widgets
                  .filter((item) => item.option !== widget.option)
                  .map(({ number }) => number),
              )
            : field),
          name,
        }));
  const newField = await createWidget(engine, target, {
    after: widget.number,
    option,
    pageId,
    rectangle: state.rectangle,
    style: {
      ...state.style,
      ...(hasBorder === false && { borderColor: undefined }),
      ...(hasBorder === true && {
        borderColor: state.style.borderColor ?? BORDER_COLOR,
        borderWidth: state.style.borderWidth || 1,
      }),
    },
  });
  const newWidget = newField.widgets[newField.widgets.length - 1];

  swapWidgets(
    engine,
    pageId,
    {
      changedFields: [
        {
          field,
          newField: getFieldWithout(
            field,
            [widget.number],
            isSameField ? newWidget : undefined,
          ),
        },
      ],
      hidden: [widget.number],
      namedFields: isSameField || otherField ? [] : [newField],
      shown: [newWidget.number],
    },
    stepId,
  );
  return newWidget.number;
}

/** The field to join, if there is one with this name. */
function findField(
  engine: Engine,
  { flags, type }: Field,
  name: string,
): Field | undefined {
  const field = readForm(engine).find((item) => item.name === name);

  if (!field) {
    return undefined;
  }
  if (
    field.type !== type ||
    (field.flags & FLAG_COMBO_BOX) !== (flags & FLAG_COMBO_BOX)
  ) {
    throw new Error('Another kind of field already has this name.');
  }
  // What it holds would come back from a removed page
  if (
    !getFieldPages([field]).some((id) => engine.document.pageIds.includes(id))
  ) {
    throw new Error(NAME_ERROR);
  }
  return field;
}

/** The value that checks a new place of a field. */
function getOption(
  { type, widgets }: Field,
  option: string,
  isWanted: boolean,
): string {
  const options = widgets.map((widget) => widget.option);

  if (isToggle({ type })) {
    checkOption(option);
  }
  if (type !== 'radio') {
    // The boxes that share a name are checked together
    return isWanted ? option : (options.at(0) ?? option);
  }
  if (isWanted && options.includes(option)) {
    throw new Error('Another button of this group already has this value.');
  }
  return getFreeName(option, options);
}

/** With the dot at its end. */
function getParentName(name: string): string {
  return name.slice(0, name.lastIndexOf('.') + 1);
}
