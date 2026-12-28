import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';

import { type TextEdit } from '../types/Text';
import { type PDFApp } from './PDFApp';
import { editSelectedText, updateTextLook } from './selectionActions';
import { createText } from './typingActions';

describe('typingActions', () => {
  const setup = () => {
    const line = {
      angle: 0,
      height: 10,
      id: 1,
      letters: ['a', 'b', 'c'].map((text, charIndex) => ({
        charIndex,
        end: charIndex + 1,
        start: charIndex,
        text,
      })),
      width: 3,
      x: 0,
      y: 0,
    };
    const edit = { canBreak: true, lines: [line], style: {} };
    const opened = Promise.withResolvers<TextEdit>();
    const engine = {
      finishTextEdit: vi.fn<() => void>(),
      startNewText: vi.fn<() => Promise<TextEdit>>(() => opened.promise),
      startTextEdit: vi.fn<() => Promise<TextEdit>>(() => opened.promise),
      updateTextEdit: vi.fn<(changes: { text: string }) => Promise<unknown>>(
        () => Promise.resolve(edit),
      ),
    };
    const field = {
      focus: () => {},
      selectionDirection: 'forward',
      selectionEnd: 0,
      selectionStart: 0,
      setSelectionRange(start: number, end: number) {
        this.selectionStart = start;
        this.selectionEnd = end;
      },
      value: 'abc',
    };
    const store = createStore(() => ({
      contents: {
        4: {
          lines: [line],
          objects: [{ id: 7, lineIds: [1], type: 'text' }],
          version: 0,
        },
      },
      pages: [{ id: 4, version: 0 }],
      redactions: [],
      selection: { ids: [7], pageId: 4, type: 'objects' },
      styles: { text: { size: 12 } },
      textLook: {},
    }));
    const app = {
      ...store,
      engine,
      typingField: { current: field },
      typingStart: { current: undefined },
    };
    return {
      app: app as unknown as PDFApp,
      engine,
      field,
      open: (letters = line.letters) =>
        opened.resolve({
          ...edit,
          lines: [{ ...line, letters }],
        } as unknown as TextEdit),
      refuse: () => opened.reject(new Error('Refused.')),
    };
  };

  it('keeps the keys typed before the text is ready', async () => {
    const { app, engine, field, open } = setup();
    const start = editSelectedText(app);
    field.value += 'de';
    open();
    await start;

    expect(engine.updateTextEdit).toHaveBeenCalledWith({ text: 'abcde' });
    expect(field).toMatchObject({ selectionEnd: 5, value: 'abcde' });
  });

  it('keeps the first keys of a new text', async () => {
    const { app, engine, field, open } = setup();
    const start = createText(app, 4, { x: 0, y: 0 });
    field.value += 'New';
    open([]);
    await start;

    expect(engine.updateTextEdit).toHaveBeenCalledWith({ text: 'New' });
  });

  it('does not end the text that starts when its page is read again', async () => {
    const { app, engine, open } = setup();
    const start = editSelectedText(app);
    await updateTextLook(app);
    open();
    await start;

    expect(engine.startTextEdit).toHaveBeenCalledOnce();
    expect(engine.finishTextEdit).not.toHaveBeenCalled();
    expect(app.getState().typing).toBeDefined();
  });

  it('gives the text back to the field when it cannot be edited', async () => {
    const { app, field, refuse } = setup();
    const start = editSelectedText(app);
    field.value += 'de';
    refuse();
    await start;

    expect(field.value).toBe('abc');
    expect(app.getState().typing).toBeUndefined();
    expect(app.getState().message?.text).toBe('Refused.');
  });
});
