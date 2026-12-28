import { type Request } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpError } from '@/platform/api/HttpError';

import { getTracks } from './getTracks';
import { requestJamendoAPI } from './utils/requestJamendoAPI';

vi.mock('@/platform/api/config', () => ({
  config: { jamendo: { clientId: 'id' } },
}));
vi.mock('./utils/requestJamendoAPI', () => ({
  requestJamendoAPI: vi.fn<typeof requestJamendoAPI>(),
}));

function requestWith(query: Request['query']): Request {
  return { query } as unknown as Request;
}

describe('getTracks', () => {
  beforeEach(() => {
    vi.mocked(requestJamendoAPI).mockResolvedValue([]);
  });

  it('sorts with order without tag', async () => {
    await getTracks(requestWith({ order: 'popularity_total' }));

    expect(requestJamendoAPI).toHaveBeenCalledWith(
      '/tracks',
      expect.objectContaining({ order: 'popularity_total' }),
    );
  });

  it('sorts with boost with a tag', async () => {
    await getTracks(requestWith({ order: 'popularity_week', tag: 'rock' }));

    expect(requestJamendoAPI).toHaveBeenCalledWith(
      '/tracks',
      expect.objectContaining({ boost: 'popularity_week', tags: 'rock' }),
    );
  });

  it('sorts a search with order', async () => {
    await getTracks(requestWith({ order: 'popularity_month', search: 'jazz' }));

    const [, parameters] = vi.mocked(requestJamendoAPI).mock.lastCall!;
    expect(parameters).toMatchObject({
      order: 'popularity_month',
      search: 'jazz',
      type: 'single albumtrack',
    });
    expect(parameters).not.toHaveProperty('boost');
  });

  it.each([
    ['Sunday  night', 'sunday AND night'],
    ['Safe and Warm', 'safe AND warm'],
    ["Rock'n'Roll (AC/DC) - Más", "rock'n'roll AND ac AND dc AND más"],
    ['and', 'and'],
    ['?', '?'],
  ])('looks for all the words of %j', async (search, expected) => {
    await getTracks(requestWith({ search }));

    expect(requestJamendoAPI).toHaveBeenCalledWith(
      '/tracks',
      expect.objectContaining({ search: expected }),
    );
  });

  it.each([
    { order: 'unknown' },
    // Valid order, but not a valid boost
    { order: 'relevance', tag: 'jazz' },
    { order: 'popularity_total', tag: ['rock', 'pop'] },
    { order: 'popularity_total', tag: 'rock&client_id=other' },
    { search: ' ' },
    { search: ['rock', 'pop'] },
    { search: 'a'.repeat(101) },
  ])('rejects $order / $tag / $search with a 400', async (query) => {
    const promise = getTracks(requestWith(query));

    await expect(promise).rejects.toBeInstanceOf(HttpError);
    await expect(promise).rejects.toMatchObject({ status: 400 });
    expect(requestJamendoAPI).not.toHaveBeenCalled();
  });
});
