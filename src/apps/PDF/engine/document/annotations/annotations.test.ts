import { describe, expect, it } from 'vitest';

import { type NewAnnotation } from '../../../types/Annotation';
import { type Box } from '../../../types/Geometry';
import { drawPage } from '../../core/drawPage';
import { createTestEngine, readTestFile } from '../../testing/createTestEngine';
import { createTestFile } from '../../testing/createTestFile';

describe('annotations', () => {
  const COLOR = '#ff8000';

  const box = { height: 40, width: 60, x: 100, y: 80 };

  const newAnnotations: NewAnnotation[] = [
    {
      box,
      color: COLOR,
      fillColor: '#00ff00',
      lineWidth: 3,
      type: 'rectangle',
    },
    { box, color: COLOR, lineWidth: 1, type: 'ellipse' },
    { color: COLOR, frames: [{ ...box, angle: 0 }], type: 'highlight' },
    { color: COLOR, frames: [{ ...box, angle: 0 }], type: 'strikeout' },
    { color: COLOR, frames: [{ ...box, angle: 0 }], type: 'underline' },
    {
      color: COLOR,
      from: { x: 100, y: 80 },
      lineWidth: 2,
      to: { x: 160, y: 120 },
      type: 'line',
    },
    {
      color: COLOR,
      from: { x: 100, y: 80 },
      lineWidth: 2,
      to: { x: 160, y: 120 },
      type: 'arrow',
    },
    {
      color: COLOR,
      lineWidth: 2,
      paths: [
        [
          { x: 100, y: 80 },
          { x: 130, y: 120 },
        ],
        [
          { x: 140, y: 80 },
          { x: 160, y: 120 },
        ],
      ],
      type: 'ink',
    },
    { color: COLOR, point: { x: 100, y: 80 }, text: 'Où ?', type: 'note' },
  ];

  async function openTestFile(file = createTestFile()) {
    const { engine, methods } = await createTestEngine();
    methods.openFile(file);

    return {
      draw: () => drawPage(engine.pdfium, engine.document.getPage(0), 1).pixels,
      engine,
      methods,
      saveAndReopen: async () => {
        const { differentPages, file: savedFile } = await methods.saveFile();
        methods.openFile(new Uint8Array(await savedFile.arrayBuffer()));
        return differentPages;
      },
    };
  }

  function expectBox(received: Box, expected: Box, tolerance: number) {
    (['height', 'width', 'x', 'y'] as const).forEach((key) => {
      expect(Math.abs(received[key] - expected[key])).toBeLessThan(tolerance);
    });
  }

  it.each(newAnnotations)('adds a $type', async (newAnnotation) => {
    const { draw, engine, methods, saveAndReopen } = await openTestFile();
    const before = draw();

    const id = await methods.addAnnotation(0, newAnnotation);
    const [annotation] = methods.getAnnotations(0);
    expect(annotation).toMatchObject({
      color: COLOR,
      id,
      isLocked: false,
      pageId: 0,
      text: newAnnotation.type === 'note' ? 'Où ?' : '',
      type: newAnnotation.type,
    });
    if (newAnnotation.type !== 'note') {
      expectBox(annotation.box, box, 8);
    }
    const after = draw();
    expect(after).not.toEqual(before);

    methods.undo();
    expect(methods.getAnnotations(0)).toEqual([]);
    expect(draw()).toEqual(before);
    methods.redo();
    expect(draw()).toEqual(after);

    await expect(saveAndReopen()).resolves.toEqual([]);
    expect(methods.getAnnotations(0)).toMatchObject([
      { box: annotation.box, color: COLOR, type: newAnnotation.type },
    ]);
    expect(engine.document.state.canUndo).toBe(false);
    expect(draw()).toEqual(after);
  });

  it('adds a signature upright on a turned page', async () => {
    const { draw, methods } = await openTestFile();
    const picture = methods.exportPage(0, 0.1);
    methods.rotatePages([0], 1);
    const before = draw();

    await methods.addAnnotation(0, { box, picture, type: 'signature' });
    const [annotation] = methods.getAnnotations(0);
    expect(annotation.type).toBe('signature');
    expectBox(annotation.box, box, 0.01);
    expect(draw()).not.toEqual(before);
    expect(() =>
      methods.changeAnnotation(0, annotation.id, { color: COLOR }),
    ).toThrow('This annotation can only be moved or deleted.');
  });

  it('refuses a picture that is not one', async () => {
    const { engine, methods } = await openTestFile();

    await expect(
      methods.addAnnotation(0, {
        box,
        picture: new Blob(['text']),
        type: 'signature',
      }),
    ).rejects.toThrow('This picture is not a PNG nor a JPEG, or is damaged.');
    expect(methods.getAnnotations()).toEqual([]);
    expect(engine.document.state.canUndo).toBe(false);
  });

  it.each(newAnnotations)('changes a $type', async (newAnnotation) => {
    const { draw, methods } = await openTestFile();
    const id = await methods.addAnnotation(0, newAnnotation);
    const [annotation] = methods.getAnnotations(0);
    const before = draw();
    const newBox = { height: 80, width: 90, x: 20, y: 200 };

    methods.changeAnnotation(0, id, { box: newBox, text: 'Here' }, 1);
    methods.changeAnnotation(0, id, { color: '#0000ff' }, 1);
    const [changedAnnotation] = methods.getAnnotations(0);
    expect(changedAnnotation).toMatchObject({ color: '#0000ff', text: 'Here' });
    expectBox(changedAnnotation.box, newBox, 8);

    methods.undo();
    expect(methods.getAnnotations(0)).toEqual([annotation]);
    expect(draw()).toEqual(before);
  });

  it.each(['ellipse', 'highlight', 'ink'])(
    'makes a drawing of type %s see-through',
    async (type) => {
      const { draw, methods, saveAndReopen } = await openTestFile();
      const newAnnotation = newAnnotations.find(
        (item) => item.type === type,
      ) as NewAnnotation;
      const id = await methods.addAnnotation(0, newAnnotation);
      const before = draw();

      methods.changeAnnotation(0, id, { opacity: 0.5 });
      expect(methods.getAnnotations(0)).toMatchObject([{ opacity: 0.5 }]);
      const after = draw();
      expect(after).not.toEqual(before);

      methods.undo();
      expect(methods.getAnnotations(0)).toMatchObject([{ opacity: 1 }]);
      expect(draw()).toEqual(before);
      methods.redo();
      await expect(saveAndReopen()).resolves.toEqual([]);
      expect(methods.getAnnotations(0)).toMatchObject([{ opacity: 0.5 }]);
      expect(draw()).toEqual(after);
    },
  );

  it('keeps the size of a rectangle whose line is inside its frame', async () => {
    const { draw, methods } = await openTestFile(
      createTestFile([
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 400] >>',
        '<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>',
        `<< /Type /Annot /Subtype /Square /Rect [50 50 150 150]
          /RD [10 10 10 10] /C [1 0 0] /BS << /W 2 >> >>`,
      ]),
    );
    const [{ id }] = methods.getAnnotations(0);

    methods.changeAnnotation(0, id, { color: '#00a050' });
    const [{ box: changedBox }] = methods.getAnnotations(0);
    const after = draw();
    methods.undo();
    methods.redo();
    expect(methods.getAnnotations(0)[0].box).toEqual(changedBox);
    expect(draw()).toEqual(after);
  });

  it('moves, changes and deletes those of the file', async () => {
    const { draw, methods, saveAndReopen } = await openTestFile(
      await readTestFile('annotations.pdf'),
    );
    const annotations = methods.getAnnotations(0);
    const before = draw();
    expect(annotations.map(({ type }) => type).toSorted()).toEqual([
      'highlight',
      'ink',
      'note',
    ]);

    for (const { box: oldBox, id } of annotations) {
      const newBox = { ...oldBox, x: oldBox.x + 10, y: oldBox.y + 20 };
      methods.changeAnnotation(0, id, { box: newBox });
      expectBox(
        methods.getAnnotations(0).find((item) => item.id === id)?.box as Box,
        newBox,
        0.01,
      );
      methods.changeAnnotation(0, id, { color: '#0000ff' });
      methods.undo();
      methods.undo();
      expect(draw()).toEqual(before);
    }
    expect(methods.getAnnotations(0)).toEqual(annotations);

    methods.deleteAnnotations(0, [annotations[1].id]);
    await expect(saveAndReopen()).resolves.toEqual([]);
    expect(methods.getAnnotations(0).map(({ type }) => type)).toEqual([
      annotations[0].type,
      annotations[2].type,
    ]);
  });
});
