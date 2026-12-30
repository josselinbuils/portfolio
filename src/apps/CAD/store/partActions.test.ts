import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { blobToBase64 } from '@/apps/shared/utils/blobToBase64';

import { type CataloguePart } from '../types/CataloguePart';
import { downloadPart } from '../utils/partsLibrary/libraryClient';
import {
  confirmDraft,
  editFeature,
  openDocument,
  renameFile,
  undoLast,
} from './actions';
import { addPart, replacePart } from './partActions';
import { useCADStore } from './useCADStore';

vi.mock('@/apps/shared/utils/blobToBase64');
vi.mock('../utils/partsLibrary/libraryClient');

describe('partActions', () => {
  const { signal } = new AbortController();

  const createNut = (thread: string): CataloguePart => ({
    attributes: { nominalSize: thread, thread },
    family: 'hex-nut',
    fileSize: 4,
    fileUrl: '',
    id: `nut_${thread.toLowerCase()}`,
    licence: 'MIT',
    name: `ISO 4032 hex nut, ${thread}`,
    sha256: '',
    source: 'step.parts',
    standard: 'ISO 4032',
    tags: ['nut'],
  });

  const getFeature = () => useCADStore.getState().history.present[0];

  beforeEach(async () => {
    vi.mocked(downloadPart).mockImplementation(({ id }) =>
      Promise.resolve(new File([id], 'ISO 4032 M3.step')),
    );
    vi.mocked(blobToBase64).mockImplementation((file) => file.text());
    openDocument([]);
    await addPart(createNut('M3'), signal);
  });

  afterEach(() => {
    openDocument([]);
  });

  it('adds a part with its credit, which can be undone', () => {
    expect(getFeature()).toMatchObject({
      format: 'step',
      name: 'ISO 4032 M3',
      part: { id: 'nut_m3', licence: 'MIT', name: 'ISO 4032 M3' },
      type: 'import',
    });
    undoLast();
    expect(getFeature()).toBeUndefined();
  });

  it('changes the size, and the name with it', async () => {
    expect(getFeature()).toMatchObject({ data: 'nut_m3' });
    editFeature(getFeature().id);
    await replacePart(createNut('M5'), signal);
    confirmDraft();

    expect(getFeature()).toMatchObject({
      data: 'nut_m5',
      name: 'ISO 4032 M5',
      part: { id: 'nut_m5', name: 'ISO 4032 M5' },
    });
  });

  it('keeps the name that the user gave', async () => {
    renameFile(getFeature().id, 'Lock');
    editFeature(getFeature().id);
    await replacePart(createNut('M5'), signal);
    confirmDraft();

    expect(getFeature()).toMatchObject({
      name: 'Lock',
      part: { id: 'nut_m5' },
    });
  });

  it('forgets a size that is no longer wanted', async () => {
    editFeature(getFeature().id);
    await replacePart(createNut('M5'), AbortSignal.abort());
    confirmDraft();

    expect(getFeature()).toMatchObject({ part: { id: 'nut_m3' } });
  });
});
