import { describe, expect, it, vi } from 'vitest';

import { type Feature } from '../types/Feature';
import { EMPTY_MODEL, isLoading } from './isLoading';
import { useCADStore } from './useCADStore';

vi.mock('./loadFirstSample', () => ({ loadFirstSample: () => undefined }));

describe('isLoading', () => {
  function isLoadingWith(
    state: Partial<ReturnType<typeof useCADStore.getState>>,
  ): boolean {
    return isLoading({ ...useCADStore.getState(), isBusy: true, ...state });
  }

  const importedFile = {
    data: '',
    format: 'step',
    id: 'file',
    name: 'File',
    type: 'import',
  } as Feature;
  const history = { future: [], past: [], present: [importedFile] };
  const model = { ...EMPTY_MODEL };

  it('is true until the document is built', () => {
    expect(isLoadingWith({ model: undefined })).toBe(true);
    expect(isLoadingWith({ model: EMPTY_MODEL })).toBe(true);
    expect(isLoadingWith({ model })).toBe(false);
    expect(isLoadingWith({ isBusy: false, model: undefined })).toBe(false);
  });

  it('is true until the bodies of the imported file are there', () => {
    expect(isLoadingWith({ history, model })).toBe(true);
    expect(
      isLoadingWith({ history, model: { ...model, errors: { file: 'No' } } }),
    ).toBe(false);
  });
});
