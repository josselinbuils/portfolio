import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Logger } from '@/platform/api/Logger';

import { type JamendoTrackParameters } from '../interfaces/JamendoTrackParameters';
import { requestJamendoAPI } from './requestJamendoAPI';

describe('requestJamendoAPI', () => {
  beforeEach(() => {
    vi.spyOn(Logger, 'info').mockImplementation(() => {});
  });

  async function requestAnswering(body: string) {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.resolve(new Response(body))),
    );
    return requestJamendoAPI('/tracks', {} as JamendoTrackParameters);
  }

  it('returns the results', async () => {
    const body = { headers: { status: 'success' }, results: [{ id: '1' }] };

    await expect(requestAnswering(JSON.stringify(body))).resolves.toEqual([
      { id: '1' },
    ]);
  });

  it('rejects with the error of the API', async () => {
    const headers = { code: 5, error_message: 'Invalid id', status: 'failed' };

    await expect(
      requestAnswering(JSON.stringify({ headers, results: [] })),
    ).rejects.toThrow('code 5: Invalid id');
  });

  it.each(['<html>502</html>', '{"headers":', ''])(
    'rejects the invalid answer "%s"',
    async (body) => {
      await expect(requestAnswering(body)).rejects.toThrow(SyntaxError);
    },
  );
});
