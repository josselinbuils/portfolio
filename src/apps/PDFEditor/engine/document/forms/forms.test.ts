import { describe, expect, it, vi } from 'vitest';

import { type FormField } from '../../../types/FormField';
import { drawPage } from '../../core/drawPage';
import { createTestEngine, readTestFile } from '../../testing/createTestEngine';
import { createStream, createTestFile } from '../../testing/createTestFile';
import { inflateStreams } from '../../testing/inflateStreams';

describe('forms', () => {
  async function openTestFile() {
    const { engine, methods } = await createTestEngine();
    methods.openFile(createTestFile());

    return {
      draw: () => drawPage(engine.pdfium, engine.document.getPage(1), 1).pixels,
      engine,
      getField: (label: string) =>
        methods
          .getFields(1)
          .find((field) => field.label === label) as FormField,
      methods,
      saveAndReopen: async () => {
        const { differentPages, file } = await methods.saveFile();
        expect(differentPages).toEqual([]);
        methods.openFile(new Uint8Array(await file.arrayBuffer()));
        return inflateStreams(file);
      },
    };
  }

  it('lists the fields in the order of the tab key', async () => {
    const { methods } = await openTestFile();

    expect(methods.getFields(0)).toEqual([]);
    expect(methods.getFields(1)).toMatchObject([
      {
        box: { height: 20, width: 100, x: 50, y: 80 },
        fontSize: 12,
        isMultiline: false,
        isReadOnly: false,
        isRequired: true,
        label: 'Your name',
        maxLength: 10,
        pageId: 1,
        type: 'text',
        value: '',
      },
      { isChecked: false, label: 'agree', option: 'Yes', type: 'checkbox' },
      { isChecked: false, label: 'size', option: 'Small', type: 'radio' },
      { isChecked: false, label: 'size', option: 'Large', type: 'radio' },
      {
        isEditable: false,
        isMultiple: false,
        label: 'color',
        options: [
          { label: 'Red', value: 'r' },
          { label: 'Green', value: 'g' },
        ],
        type: 'choice',
        values: ['r'],
      },
      { isReadOnly: true, label: 'total', type: 'text', value: '42' },
    ]);
  });

  it.each([
    ['Your name', 'Zoé', { value: 'Zoé' }],
    ['agree', 'Yes', { isChecked: true }],
    ['color', 'g', { values: ['g'] }],
    ['color', '', { values: [] }],
  ])('fills in the field "%s" with "%s"', async (label, value, expected) => {
    const { draw, getField, methods, saveAndReopen } = await openTestFile();
    const field = getField(label);
    const before = draw();

    await methods.setFieldValue(field.id, value);
    expect(getField(label)).toEqual({ ...field, ...expected });
    const after = draw();
    expect(after).not.toEqual(before);

    methods.undo();
    expect(getField(label)).toEqual(field);
    expect(draw()).toEqual(before);
    methods.redo();
    expect(draw()).toEqual(after);

    await expect(saveAndReopen()).resolves.not.toContain('/XFA');
    expect(getField(label)).toMatchObject(expected);
    expect(draw()).toEqual(after);
  });

  it('checks one radio button at a time', async () => {
    const { getField, methods } = await openTestFile();
    const { id } = getField('size');
    const getOptions = () =>
      methods
        .getFields(1)
        .flatMap((field) =>
          field.type === 'radio' && field.isChecked ? [field.option] : [],
        );

    await methods.setFieldValue(id, 'Small');
    expect(getOptions()).toEqual(['Small']);
    await methods.setFieldValue(id, 'Large');
    expect(getOptions()).toEqual(['Large']);
    await expect(methods.setFieldValue(id, '')).rejects.toThrow(
      'One of these options has to stay checked.',
    );
    methods.undo();
    methods.undo();
    expect(getOptions()).toEqual([]);
  });

  it.each([
    ['Your name', 'Maximilienne', 'This field holds 10 characters at most.'],
    ['Your name', 'Zoé\nMax', 'This field only has one line.'],
    ['agree', 'No', 'This option is not one of the field.'],
    ['color', 'blue', 'This option is not one of the field.'],
    ['color', ['r', 'g'], 'Only one option of this field can be chosen.'],
    ['total', '43', 'This field can only be read.'],
  ])(
    'refuses to fill in the field "%s" with "%s"',
    async (label, value, message) => {
      const { engine, getField, methods } = await openTestFile();

      await expect(
        methods.setFieldValue(getField(label).id, value),
      ).rejects.toThrow(message);
      expect(engine.document.state.canUndo).toBe(false);
    },
  );

  it('refuses a field that does not tell its font', async () => {
    const { engine, methods } = await openTestFile();
    methods.openFile(
      createTestFile([
        '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [4 0 R] >> >>',
        '<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 400] >>',
        '<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>',
        `<< /Type /Annot /Subtype /Widget /F 4 /Rect [50 300 250 320]
          /FT /Tx /T (name) /DA (0 0 1 rg) >>`,
      ]),
    );
    const [field] = methods.getFields(0);

    await expect(methods.setFieldValue(field.id, 'Lucy')).rejects.toThrow(
      'could not be filled in',
    );
    expect(methods.getFields(0)).toEqual([field]);
    expect(engine.document.state.canUndo).toBe(false);
  });

  it('draws a field once, which takes memory for good', async () => {
    const { engine, getField, methods } = await openTestFile();
    const redraw = vi.spyOn(engine.pdfium, 'EPDFAnnot_GenerateFormFieldAP');

    await methods.setFieldValue(getField('Your name').id, 'Lucy');
    methods.undo();
    expect(redraw).toHaveBeenCalledOnce();
  });

  it('writes the letters that the font of the field does not have', async () => {
    const { draw, engine, getField, methods, saveAndReopen } =
      await openTestFile();
    const { id } = getField('Your name');
    const before = draw();

    await methods.setFieldValue(id, 'Łucja Ж');
    const after = draw();
    expect(after).not.toEqual(before);
    await expect(methods.setFieldValue(id, '日本')).rejects.toThrow(
      'The app has no font to write “日” in this field.',
    );
    expect(draw()).toEqual(after);
    methods.undo();
    expect(engine.document.state.canUndo).toBe(false);
    expect(draw()).toEqual(before);

    methods.redo();
    await saveAndReopen();
    expect(draw()).toEqual(after);
  });

  it('reads and changes a long value, that a file keeps in a stream', async () => {
    const { draw, methods, saveAndReopen } = await openTestFile();
    methods.openFile(
      createTestFile([
        `<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [5 0 R]
          /DA (/F1 12 Tf 0 g) /DR << /Font << /F1 7 0 R >> >> >> >>`,
        '<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] /MediaBox [0 0 300 400] >>',
        '<< /Type /Page /Parent 2 0 R >>',
        '<< /Type /Page /Parent 2 0 R /Annots [5 0 R] >>',
        `<< /Type /Annot /Subtype /Widget /F 4 /Rect [50 300 250 320]
          /FT /Tx /T (long) /V 6 0 R /RV 6 0 R >>`,
        createStream('', 'A long value'),
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      ]),
    );
    const [{ id, ...field }] = methods.getFields(1);
    expect(field).toMatchObject({ value: 'A long value' });

    await methods.setFieldValue(id, 'Short');
    const after = draw();
    await expect(saveAndReopen()).resolves.not.toContain('A long value');
    expect(methods.getFields(1)).toMatchObject([{ value: 'Short' }]);
    expect(draw()).toEqual(after);
  });

  it('fills in a real form', async () => {
    const { methods, saveAndReopen } = await openTestFile();
    methods.openFile(await readTestFile('form.pdf'));
    const fields = methods.getFields(0);
    expect(fields).toHaveLength(23);

    for (const { id, ...field } of fields) {
      await methods.setFieldValue(
        id,
        field.type === 'checkbox' ? field.option : 'A',
        1,
      );
    }
    await expect(saveAndReopen()).resolves.not.toContain('/XFA');
    methods.getFields(0).forEach((field) => {
      expect(field).toMatchObject(
        field.type === 'checkbox' ? { isChecked: true } : { value: 'A' },
      );
    });
  });
});
