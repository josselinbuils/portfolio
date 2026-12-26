import { HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

/** Official API, which gives the lists and their order. */
const API_URL = 'https://hacker-news.firebaseio.com/v0';
/** Also gives all the comments of a story at once. */
const SEARCH_API_URL = 'https://hn.algolia.com/api/v1';
const TIMEOUT_MS = 10_000;

export type HackerNewsComment = {
  author: string | null;
  children: HackerNewsComment[];
  created_at_i: number;
  id: number;
  text: string | null;
};

export type HackerNewsItem = {
  by?: string;
  dead?: boolean;
  deleted?: boolean;
  descendants?: number;
  id: number;
  /** Comments of the item, the best ones first. */
  kids?: number[];
  score?: number;
  text?: string;
  time: number;
  title?: string;
  type: string;
  url?: string;
};

export function fetchCommentTree(id: number): Promise<HackerNewsComment> {
  return fetchJson(`${SEARCH_API_URL}/items/${id}`);
}

/** An unknown item is null. */
export function fetchItem(id: number): Promise<HackerNewsItem | null> {
  return fetchJson(`${API_URL}/item/${id}.json`);
}

export function fetchItemIds(list: string): Promise<number[]> {
  return fetchJson(`${API_URL}/${list}.json`);
}

/** The best ones first. */
export async function searchStoryIds(
  words: string,
  count: number,
): Promise<number[]> {
  const params = new URLSearchParams({
    attributesToRetrieve: 'objectID',
    hitsPerPage: String(count),
    query: words,
    tags: 'story',
  });
  const { hits } = await fetchJson<{ hits: { objectID: string }[] }>(
    `${SEARCH_API_URL}/search?${params.toString()}`,
  );
  return hits.map(({ objectID }) => Number(objectID));
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (response.status === HTTP_NOT_FOUND) {
    throw new HttpError(HTTP_NOT_FOUND, `${url} not found`);
  }
  if (!response.ok) {
    throw new Error(
      `Hacker News API error on ${url}: ${response.status} ${response.statusText}`,
    );
  }
  return (await response.json()) as T;
}
