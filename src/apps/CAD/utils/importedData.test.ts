import { describe, expect, it, vi } from 'vitest';

import { blobToBase64 } from '@/apps/shared/utils/blobToBase64';

import { readImportedData, writeImportedData } from './importedData';

vi.mock('@/apps/shared/utils/blobToBase64');

describe('importedData', () => {
  const content = 'CARTESIAN_POINT(0.,0.,0.);'.repeat(100);

  const toUrl = async (blob: Blob) =>
    `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
  const read = async (dataUrl: string) =>
    new TextDecoder().decode(await readImportedData(dataUrl));

  it('is smaller than the file, and gives it back', async () => {
    vi.mocked(blobToBase64).mockImplementation(toUrl);
    const dataUrl = await writeImportedData(new File([content], 'part.step'));

    expect(dataUrl.length).toBeLessThan(content.length / 4);
    expect(await read(dataUrl)).toBe(content);
  });

  it('is also read when it is not compressed', async () => {
    expect(await read(await toUrl(new Blob([content])))).toBe(content);
  });
});
