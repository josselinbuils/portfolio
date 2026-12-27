import { describe, expect, it } from 'vitest';

import { createTestEngine, readTestFile } from '../testing/createTestEngine';

describe('Engine', () => {
  it('opens a file', async () => {
    const { engine, methods } = await createTestEngine();

    expect(methods.openFile(await readTestFile('google-docs.pdf'))).toEqual({
      info: {
        hasForm: false,
        isProtected: false,
        isSigned: false,
        permissions: {
          canAnnotate: true,
          canAssemble: true,
          canCopy: true,
          canEdit: true,
          canFillForms: true,
          canPrint: true,
        },
        title: 'PDF Example Document',
      },
      type: 'open',
    });
    expect(engine.document.state).toEqual({
      canRedo: false,
      canUndo: false,
      isChanged: false,
      pages: [{ height: 842, id: 0, turns: 0, version: 0, width: 596 }],
      stepCount: 0,
    });
  });

  it('gives the size of the pages as they are shown', async () => {
    const { engine, methods } = await createTestEngine();
    methods.openFile(await readTestFile('rotated-cropped.pdf'));

    expect(
      engine.document.state.pages.map(({ height, width }) => [width, height]),
    ).toEqual([
      [384, 504],
      [378, 288],
      [352, 294],
      [546, 352],
    ]);
  });

  it('asks for the password of a protected file', async () => {
    const { methods } = await createTestEngine();
    const file = await readTestFile('encrypted.pdf');

    expect(methods.openFile(file)).toEqual({ type: 'locked' });
    expect(methods.openFile(file, 'wrong')).toEqual({ type: 'locked' });
    expect(methods.openFile(file, 'view')).toMatchObject({
      info: {
        isProtected: true,
        permissions: { canAssemble: false, canEdit: true },
      },
      type: 'open',
    });
    expect(() => methods.unlockPermissions('wrong')).toThrow(
      'This is not the password of the author.',
    );
    expect(methods.unlockPermissions('master').permissions.canAssemble).toBe(
      true,
    );
  });

  it('refuses what is not a PDF and keeps the previous file', async () => {
    const { engine, methods } = await createTestEngine();
    const file = await readTestFile('plain-text.pdf');
    const error = 'This file is not a PDF, or it is too damaged to be opened.';
    methods.openFile(file);

    expect(() =>
      methods.openFile(new TextEncoder().encode('Not a PDF')),
    ).toThrow(error);
    expect(() => methods.openFile(file.slice(0, 500))).toThrow(error);
    expect(methods.getTextLines(0)).toHaveLength(7);
    expect(engine.pdfium.sources.size).toBe(1);
  });

  it('closes the file', async () => {
    const { engine, methods } = await createTestEngine();
    methods.openFile(await readTestFile('plain-text.pdf'));
    methods.getTextLines(0);
    methods.closeFile();

    expect(engine.pdfium.sources.size).toBe(0);
    expect(() => methods.getTextLines(0)).toThrow('No file is open.');
  });
});
