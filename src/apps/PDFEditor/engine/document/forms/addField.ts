import { type NewField, type WidgetId } from '../../../types/FormField';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { FLAG_PRINT } from '../annotations/flags';
import { getRectangle } from '../annotations/getRectangle';
import { createField, NEW_FIELD } from './createField';
import { createWidget } from './createWidget';
import { FLAG_COMBO_BOX, FLAG_MULTILINE } from './fieldFlags';
import { getFreeName } from './getFreeName';
import { readForm } from './readForm';
import { swapWidgets } from './swapWidgets';
import { BORDER_COLOR } from './widgetStyle';

const NAMES: Record<NewField['type'], string> = {
  checkbox: 'Box 1',
  choice: 'List 1',
  radio: 'Choice 1',
  text: 'Text 1',
};
const OPTIONS = ['Option 1', 'Option 2'];
const STYLE_SOLID = 1;

/** Puts a field on a page, upright as the page is shown. */
export async function addField(
  engine: Engine,
  pageId: PageId,
  { box, group, isMultiline = false, type }: NewField,
): Promise<WidgetId> {
  const { document } = engine;
  const fields = readForm(engine);
  const radioGroup = fields.find(
    (field) =>
      type === 'radio' &&
      field.type === type &&
      field.name === group &&
      field.widgets.length > 0,
  );

  const field =
    radioGroup ??
    createField(engine, {
      ...NEW_FIELD,
      flags:
        (type === 'choice' ? FLAG_COMBO_BOX : 0) |
        (isMultiline ? FLAG_MULTILINE : 0),
      name: getFreeName(
        NAMES[type],
        fields.map(({ name }) => name),
      ),
      options:
        type === 'choice'
          ? OPTIONS.map((option) => ({ label: option, value: option }))
          : [],
      type,
    });
  const { turns = 0 } =
    document.state.pages.find(({ id }) => id === pageId) ?? {};

  const { widgets } = await createWidget(engine, field, {
    option:
      type === 'radio'
        ? getFreeName(
            OPTIONS[0],
            field.widgets.map(({ option }) => option),
          )
        : 'Yes',
    pageId,
    rectangle: getRectangle(document.getPageGeometry(pageId).matrix, box),
    style: {
      alignment: 0,
      borderColor: BORDER_COLOR,
      borderStyle: STYLE_SOLID,
      borderWidth: 1,
      caption: '',
      flags: FLAG_PRINT,
      rotation: turns * 90,
    },
  });

  const id = widgets[widgets.length - 1].number;

  swapWidgets(engine, pageId, {
    namedFields: radioGroup ? [] : [field],
    shown: [id],
  });
  return id;
}
