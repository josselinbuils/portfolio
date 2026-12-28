import { config } from '@/platform/api/config';
import { HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

const API_URL = 'https://oauth.reddit.com';
const TOKEN_URL = 'https://www.reddit.com/api/v1/access_token';
const TIMEOUT_MS = 10_000;
const TOKEN_EXPIRY_MARGIN_MS = 60_000;
const USER_AGENT = 'Portfolio by Josselin Buils';

type AccessToken = {
  expiresAt: number;
  value: string;
};

type TokenResponse = {
  access_token: string;
  expires_in: number;
};

let accessTokenPromise: Promise<AccessToken> | undefined;

/**
 * Calls the Reddit API with an OAuth token obtained through the password grant
 * of a "script" app, refreshing it when it is about to expire.
 */
export async function fetchReddit<T>(
  pathname: string,
  params: Record<string, string> = {},
): Promise<T> {
  const url = new URL(pathname, API_URL);

  // Without raw_json, Reddit HTML-escapes "&" in URLs, breaking preview links.
  url.search = new URLSearchParams({ ...params, raw_json: '1' }).toString();

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${(await getAccessToken()).value}`,
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (response.status === 401) {
    accessTokenPromise = undefined;
  }
  // An unknown subreddit redirects to a search
  if (response.redirected || [403, HTTP_NOT_FOUND].includes(response.status)) {
    throw new HttpError(HTTP_NOT_FOUND, `${url.pathname} not found or private`);
  }
  if (!response.ok) {
    throw new Error(
      `Reddit API error on ${url.pathname}: ${response.status} ${response.statusText}`,
    );
  }
  return (await response.json()) as T;
}

async function getAccessToken(): Promise<AccessToken> {
  if (accessTokenPromise !== undefined) {
    const accessToken = await accessTokenPromise.catch(() => undefined);

    if (accessToken !== undefined && accessToken.expiresAt > Date.now()) {
      return accessToken;
    }
  }
  accessTokenPromise = requestAccessToken();
  return accessTokenPromise;
}

async function requestAccessToken(): Promise<AccessToken> {
  const { clientId, clientSecret, password, username } = config.reddit;

  const response = await fetch(TOKEN_URL, {
    body: new URLSearchParams({ grant_type: 'password', password, username }),
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'User-Agent': USER_AGENT,
    },
    method: 'POST',
  });

  if (!response.ok) {
    throw new Error(
      `Unable to get a Reddit access token: ${response.status} ${response.statusText}`,
    );
  }

  const { access_token, expires_in } = (await response.json()) as TokenResponse;

  return {
    expiresAt: Date.now() + expires_in * 1000 - TOKEN_EXPIRY_MARGIN_MS,
    value: access_token,
  };
}
