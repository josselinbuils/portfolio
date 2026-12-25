import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/api/config', () => ({
  config: {
    reddit: {
      clientId: 'id',
      clientSecret: 'secret',
      password: 'password',
      username: 'user',
    },
  },
}));

const TOKEN_URL = 'https://www.reddit.com/api/v1/access_token';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

function urlOf(input: Parameters<typeof fetch>[0]): string {
  return input instanceof Request ? input.url : input.toString();
}

describe('fetchReddit', () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    // The access token is cached at module level
    vi.resetModules();
    fetchMock = vi.fn<typeof fetch>((input) =>
      Promise.resolve(
        urlOf(input) === TOKEN_URL
          ? jsonResponse({ access_token: 'token', expires_in: 3600 })
          : jsonResponse({ ok: true }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  async function importFetchReddit() {
    return (await import('./fetchReddit')).fetchReddit;
  }

  it('authenticates with the password grant then calls the API', async () => {
    const fetchReddit = await importFetchReddit();

    await expect(fetchReddit('/r/test/hot', { limit: '5' })).resolves.toEqual({
      ok: true,
    });

    const [tokenCall, apiCall] = fetchMock.mock.calls;
    const tokenInit = tokenCall[1] as RequestInit;
    const apiInit = apiCall[1] as RequestInit;

    expect(urlOf(tokenCall[0])).toBe(TOKEN_URL);
    expect((tokenInit.body as URLSearchParams).toString()).toBe(
      'grant_type=password&password=password&username=user',
    );
    expect(tokenInit.headers).toMatchObject({
      Authorization: `Basic ${btoa('id:secret')}`,
    });
    expect(urlOf(apiCall[0])).toBe(
      'https://oauth.reddit.com/r/test/hot?limit=5&raw_json=1',
    );
    expect(apiInit.headers).toMatchObject({ Authorization: 'Bearer token' });
  });

  it('reuses the access token until it expires', async () => {
    const fetchReddit = await importFetchReddit();

    await fetchReddit('/a');
    await fetchReddit('/b');

    const tokenCalls = fetchMock.mock.calls.filter(
      ([input]) => urlOf(input) === TOKEN_URL,
    );
    expect(tokenCalls).toHaveLength(1);
  });

  it('requests a new token after a 401', async () => {
    const fetchReddit = await importFetchReddit();

    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(jsonResponse({ access_token: 'old', expires_in: 3600 })),
    );
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(jsonResponse({}, 401)),
    );

    await expect(fetchReddit('/a')).rejects.toThrow('401');
    await fetchReddit('/b');

    const tokenCalls = fetchMock.mock.calls.filter(
      ([input]) => urlOf(input) === TOKEN_URL,
    );
    expect(tokenCalls).toHaveLength(2);
  });

  it('answers with a 404 when Reddit refuses the subreddit', async () => {
    const fetchReddit = await importFetchReddit();

    fetchMock.mockImplementation((input) =>
      Promise.resolve(
        urlOf(input) === TOKEN_URL
          ? jsonResponse({ access_token: 'token', expires_in: 3600 })
          : jsonResponse({}, 403),
      ),
    );

    await expect(fetchReddit('/r/private/hot')).rejects.toMatchObject({
      status: 404,
    });
  });
});
