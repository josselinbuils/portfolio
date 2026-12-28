import { type Request } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getMoreRedditComments } from './getMoreRedditComments';
import { fetchReddit } from './utils/fetchReddit';

vi.mock('./utils/fetchReddit', () => ({
  fetchReddit: vi.fn<() => Promise<unknown>>(),
}));

describe('getMoreRedditComments', () => {
  const fetchMock = vi.mocked(fetchReddit);

  function answer(
    { over_18 = false } = {},
    things: Record<string, unknown>[] = [],
  ) {
    fetchMock.mockImplementation((path) =>
      Promise.resolve(
        path === '/api/info'
          ? { data: { children: [{ data: { over_18 } }] } }
          : { json: { data: { things: things.map((data) => ({ data })) } } },
      ),
    );
  }

  function get(id: string, ids: unknown) {
    return getMoreRedditComments({
      params: { id },
      query: { ids },
    } as unknown as Request);
  }

  function comment(id: string, parent_id: string, link_id: string) {
    return { body: id, created_utc: 0, id, link_id, parent_id };
  }

  beforeEach(() => fetchMock.mockReset());

  it('puts the replies in their parents, without the comments of another post', async () => {
    answer({}, [
      comment('a', 't3_post', 't3_post'),
      comment('b', 't1_a', 't3_post'),
      { children: ['c', 'd'], count: 3, parent_id: 't1_b' },
      comment('e', 't3_other', 't3_other'),
      comment('f', 't3_post', 't3_post'),
    ]);

    await expect(get('post', 'a,f')).resolves.toMatchObject([
      {
        id: 'a',
        replies: [
          { id: 'b', replies: [{ count: 3, id: 't1_b', ids: ['c', 'd'] }] },
        ],
      },
      { id: 'f', replies: [] },
    ]);
    expect(fetchMock).toHaveBeenLastCalledWith('/api/morechildren', {
      api_type: 'json',
      children: 'a,f',
      link_id: 't3_post',
      sort: 'top',
    });
  });

  it('refuses the adult posts', async () => {
    answer({ over_18: true });

    await expect(get('adult', 'a')).rejects.toMatchObject({ status: 404 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['post', undefined],
    ['post', ''],
    ['post', ['a']],
    ['post', 'a,,b'],
    ['post', 'a&limit=1'],
    ['post', Array.from({ length: 101 }, () => 'a').join(',')],
    ['post,t3_other', 'a'],
  ])('refuses the post %j with the ids %j', async (id, ids) => {
    await expect(get(id, ids)).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks for one answer at a time, also after a failure', async () => {
    answer();
    await get('queue', 'a');
    const { promise, reject } = Promise.withResolvers<never>();

    fetchMock.mockReset().mockReturnValueOnce(promise);
    const [first, second] = [get('queue', 'a'), get('queue', 'b')];

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    answer();
    reject(new Error('down'));

    await expect(first).rejects.toThrow('down');
    await expect(second).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
