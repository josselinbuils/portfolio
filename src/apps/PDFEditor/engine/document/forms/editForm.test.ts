import { describe, expect, it } from 'vitest';

import {
  type FieldChanges,
  type FormField,
  type NewField,
} from '../../../types/FormField';
import { drawPage } from '../../core/drawPage';
import { createTestEngine, readTestFile } from '../../testing/createTestEngine';
import { createTestFile } from '../../testing/createTestFile';
import { inflateStreams } from '../../testing/inflateStreams';
import { getFreeName } from './getFreeName';

describe('the edition of a form', () => {
  const PLACES = {
    checkbox: { height: 14, width: 14, x: 300, y: 300 },
    choice: { height: 20, width: 150, x: 300, y: 350 },
    radio: { height: 14, width: 14, x: 300, y: 400 },
    text: { height: 20, width: 150, x: 300, y: 450 },
  } satisfies Record<NewField['type'], NewField['box']>;

  /** Without a form, unless another file is given. */
  async function openTestFile(file?: Uint8Array, pageId = 0) {
    const { engine, methods } = await createTestEngine();
    methods.openFile(file ?? (await readTestFile('plain-text.pdf')));
    const getFields = () => methods.getFields(pageId);

    return {
      add: async (type: NewField['type'], y = 0, group?: string) =>
        methods.addField(pageId, {
          box: { ...PLACES[type], y: PLACES[type].y + y },
          group,
          type,
        }),
      change: async (id: number, changes: FieldChanges) =>
        methods.changeField(pageId, id, changes),
      draw: () =>
        drawPage(engine.pdfium, engine.document.getPage(pageId), 1).pixels,
      fill: async (id: number, value: string) => {
        const field = getFields().find(({ widgetId }) => widgetId === id);
        await methods.setFieldValue(field?.id ?? 0, value);
      },
      getField: (id: number) =>
        getFields().find(({ widgetId }) => widgetId === id) as FormField,
      getFields,
      getNames: () => getFields().map(({ name }) => name),
      methods,
      saveAndReopen: async () => {
        const { differentPages, file: savedFile } = await methods.saveFile();
        expect(differentPages).toEqual([]);
        methods.openFile(new Uint8Array(await savedFile.arrayBuffer()));
        return inflateStreams(savedFile);
      },
    };
  }

  it('adds each kind of field to a file that has no form', async () => {
    const { add, draw, fill, getFields, methods, saveAndReopen } =
      await openTestFile();
    const before = draw();
    const text = await add('text');
    await add('checkbox');
    const radio = await add('radio');
    await add('radio', 20, 'Choice 1');
    const choice = await add('choice');

    const fields = getFields();
    expect(fields).toMatchObject([
      { box: PLACES.text, hasBorder: true, name: 'Text 1', value: '' },
      { isChecked: false, name: 'Box 1', type: 'checkbox' },
      { name: 'Choice 1', option: 'Option 1', type: 'radio' },
      { name: 'Choice 1', option: 'Option 2', type: 'radio' },
      { isEditable: false, name: 'List 1', type: 'choice', values: [] },
    ]);
    const after = draw();
    fields.forEach(() => methods.undo());
    expect(getFields()).toEqual([]);
    expect(draw()).toEqual(before);
    fields.forEach(() => methods.redo());
    expect(getFields()).toEqual(fields);
    expect(draw()).toEqual(after);

    await fill(text, 'Été à Łódź');
    await fill(radio, 'Option 2');
    await fill(choice, 'Option 1');
    const file = await saveAndReopen();
    expect(file).toContain('/ZapfDingbats');
    expect(file).toMatch(/\/DR/);
    expect(getFields()).toMatchObject([
      { value: 'Été à Łódź' },
      { isChecked: false },
      { isChecked: false },
      { isChecked: true },
      { values: ['Option 1'] },
    ]);
  });

  it('writes nothing of the fields that were undone or deleted', async () => {
    const { add, getNames, methods, saveAndReopen } = await openTestFile();
    await add('text');
    methods.undo();
    const id = await add('text');
    expect(getNames()).toEqual(['Text 1']);
    methods.deleteFields(0, [id]);
    await expect(saveAndReopen()).resolves.not.toMatch(/\/Widget|\/FT/);
  });

  it('gives a free name to the copies, but for the buttons of a group', async () => {
    const { add, change, getField, getNames, methods } = await openTestFile();
    const text = await add('text');
    await change(text, { defaultValue: 'Paris', isRequired: true });
    const radio = await add('radio');

    const [copy, ...others] = await methods.duplicateFields(0, [text, radio], {
      x: 0,
      y: 30,
    });
    expect(getNames()).toEqual(['Text 1', 'Choice 1', 'Text 2', 'Choice 1']);
    expect(getField(copy)).toMatchObject({
      box: { ...PLACES.text, y: 480 },
      isRequired: true,
      value: 'Paris',
    });
    expect(getField(others[0])).toMatchObject({ option: 'Option 2' });

    await methods.duplicateFields(0, [radio, ...others], { x: 0, y: 60 });
    expect(getNames().slice(4)).toEqual(['Choice 2', 'Choice 2']);
  });

  it('shares a value by name, until a place gets another one', async () => {
    const { add, fill, getField, getFields, methods, saveAndReopen } =
      await openTestFile();
    const first = await add('text');
    await fill(first, 'Paris');
    const second = await add('text', 30);
    const before = getFields();

    const joined = await methods.replaceField(0, second, { name: 'Text 1' });
    expect(getField(joined)).toMatchObject({ name: 'Text 1', value: 'Paris' });
    await fill(joined, 'Łódź');
    await saveAndReopen();
    expect(getFields()).toMatchObject([{ value: 'Łódź' }, { value: 'Łódź' }]);

    const [, place] = getFields();
    const alone = await methods.replaceField(0, place.widgetId, {
      name: 'City',
    });
    await fill(alone, 'Rome');
    expect(getFields()).toMatchObject([
      { name: 'Text 1', value: 'Łódź' },
      { name: 'City', value: 'Rome' },
    ]);
    expect(before).toMatchObject([{ value: 'Paris' }, { value: '' }]);
  });

  it('keeps the choice of a group when its buttons change', async () => {
    const { add, fill, getFields, methods, saveAndReopen } =
      await openTestFile();
    const first = await add('radio');
    const second = await add('radio', 20, 'Choice 1');
    await fill(second, 'Option 2');

    const renamed = await methods.replaceField(0, second, { option: 'Paris' });
    const expected = [
      { isChecked: false, option: 'Option 1' },
      { isChecked: true, option: 'Paris' },
    ];
    expect(getFields()).toMatchObject(expected);
    for (const [option, message] of [
      ['Paris', 'already has this value'],
      ['Été', 'without accents'],
      ['', 'without accents'],
      ['Off', 'nothing is chosen'],
    ]) {
      await expect(methods.replaceField(0, first, { option })).rejects.toThrow(
        message,
      );
    }
    methods.deleteFields(0, [renamed]);
    expect(getFields()).toMatchObject([{ isChecked: false }]);
    methods.undo();
    expect(getFields()).toMatchObject(expected);
    methods.undo();
    expect(getFields()).toMatchObject([
      { isChecked: false },
      { isChecked: true, option: 'Option 2', widgetId: second },
    ]);
    methods.redo();
    await saveAndReopen();
    expect(getFields()).toMatchObject(expected);
  });

  it.each<[NewField['type'], FieldChanges, object]>([
    ['text', { box: { height: 40, width: 90, x: 5, y: 9 } }, {}],
    ['text', { fontSize: 18 }, { fontSize: 18 }],
    ['text', { isMultiline: true }, { isMultiline: true }],
    ['text', { defaultValue: 'Rome' }, { defaultValue: 'Rome', value: 'Rome' }],
    [
      'choice',
      { options: ['Red', ' ', 'Green', 'Red'] },
      {
        options: [
          { label: 'Red', value: 'Red' },
          { label: 'Green', value: 'Green' },
        ],
      },
    ],
    [
      'checkbox',
      { defaultValue: 'Yes', isReadOnly: true },
      { defaultValue: 'Yes', isChecked: true, isReadOnly: true },
    ],
  ])('changes a field of kind "%s": %j', async (type, changes, expected) => {
    const { add, change, draw, getField, getFields, methods, saveAndReopen } =
      await openTestFile();
    const id = await add(type);
    const field = getField(id);
    const before = draw();

    await change(id, changes);
    const changedField = getField(id);
    expect(changedField).toEqual({
      ...field,
      ...expected,
      ...(changes.box && { box: changes.box }),
    });
    const after = draw();
    methods.undo();
    expect(getField(id)).toEqual(field);
    expect(draw()).toEqual(before);
    methods.redo();
    expect(draw()).toEqual(after);

    await saveAndReopen();
    const { id: _id, widgetId: _widgetId, ...content } = changedField;
    expect(getFields()).toMatchObject([content]);
    expect(draw()).toEqual(after);
  });

  it('takes the border away, and gives it back', async () => {
    const { add, draw, fill, getField, methods } = await openTestFile();
    const before = draw();
    const id = await add('text');
    const after = draw();
    const plain = await methods.replaceField(0, id, { hasBorder: false });
    expect(getField(plain)).toMatchObject({ hasBorder: false, name: 'Text 1' });
    expect(draw()).toEqual(before);
    await fill(plain, 'Paris');
    await fill(plain, '');
    await methods.replaceField(0, plain, { hasBorder: true });
    expect(draw()).toEqual(after);
  });

  it('changes a form of another app, and puts it back as it was', async () => {
    const { change, draw, fill, getFields, methods, saveAndReopen } =
      await openTestFile(createTestFile(), 1);
    const fields = getFields();
    const [name, agree, small, , color] = fields;
    const before = draw();

    await fill(name.widgetId, 'Zoé');
    await methods.duplicateFields(
      1,
      fields.slice(0, 5).map(({ widgetId }) => widgetId),
      { x: 0, y: 200 },
    );
    // The field was a single object with its place
    await methods.replaceField(1, agree.widgetId, { hasBorder: true });
    await change(small.widgetId, { box: { ...small.box, x: 5 } });
    await change(color.widgetId, { options: ['Rouge', 'Green'] });
    methods.deleteFields(1, [name.widgetId]);
    expect(getFields().map((field) => field.name)).toEqual([
      'agree',
      'size',
      'size',
      'color',
      'total',
      'name 2',
      'agree 2',
      'size 2',
      'size 2',
      'color 2',
    ]);
    expect(getFields()[3]).toMatchObject({
      options: [
        { label: 'Rouge', value: 'r' },
        { label: 'Green', value: 'g' },
      ],
      values: ['r'],
    });
    const after = draw();
    for (let index = 0; index < 6; index++) {
      methods.undo();
    }
    expect(draw()).toEqual(before);
    expect(getFields().map(({ widgetId: _, ...field }) => field)).toEqual(
      fields.map(({ widgetId: _, ...field }) => field),
    );
    for (let index = 0; index < 6; index++) {
      methods.redo();
    }
    expect(draw()).toEqual(after);
    await expect(saveAndReopen()).resolves.not.toContain('/XFA');
    expect(draw()).toEqual(after);
  });

  it('keeps the field upright on a turned page', async () => {
    const { add, getField, methods, saveAndReopen } = await openTestFile();
    methods.rotatePages([0], 1);
    const id = await add('text');
    expect(getField(id).box).toEqual(PLACES.text);
    await expect(saveAndReopen()).resolves.toContain('/R 90');
  });

  it.each([
    ['', 'cannot be given'],
    ['size', 'Another kind of field'],
    ['total.sum', 'cannot be given'],
  ])('refuses the name "%s"', async (name, message) => {
    const { getFields, methods } = await openTestFile(createTestFile(), 1);
    const fields = getFields();

    await expect(
      methods.replaceField(1, fields[0].widgetId, { name }),
    ).rejects.toThrow(message);
    expect(getFields()).toEqual(fields);
  });

  it.each([
    ['Email', ['Name'], 'Email'],
    ['Email', ['Email', 'Email 2'], 'Email 3'],
    ['Text 9', ['Text 9'], 'Text 10'],
    ['f1_01[0]', ['f1_01[0]'], 'f1_01[0] 2'],
  ])('finds a free name for "%s"', (name, names, expected) => {
    expect(getFreeName(name, names)).toBe(expected);
  });
});
