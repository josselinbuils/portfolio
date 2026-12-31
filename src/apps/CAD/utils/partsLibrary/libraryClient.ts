import { type CataloguePart } from '../../types/CataloguePart';
import { getProductKey } from './groupParts';
import { parsePage, parsePart } from './parseParts';
import { getPartName } from './partNames';

/** What a search is limited to. */
export type PartKind = { filters: Record<string, string>; name: string };

type RequestOptions<Content> = {
  error?: string;
  read: (response: Response) => Promise<Content>;
  signal?: AbortSignal;
  timeoutMs?: number;
};

const API_URL = 'https://api.step.parts/v1/parts';
const FILE_TIMEOUT_MS = 120_000;
/** In bytes. A few boards and motors are larger, up to 69 MB. */
export const MAX_FILE_SIZE = 20_000_000;
/** The largest one that the catalogue gives. */
const PAGE_SIZE = '500';
export const PART_KINDS: PartKind[] = [
  { filters: {}, name: 'All' },
  { filters: { tag: 'screw' }, name: 'Screws' },
  { filters: { tag: 'nut' }, name: 'Nuts' },
  { filters: { tag: 'washer' }, name: 'Washers' },
  { filters: { category: 'bearing' }, name: 'Bearings' },
  { filters: { family: 'heat-set-insert' }, name: 'Inserts' },
  { filters: { category: 'profile' }, name: 'Profiles' },
  { filters: { tag: 'belt' }, name: 'Belts' },
  { filters: { category: 'electronics' }, name: 'Electronics' },
];
const TIMEOUT_MS = 15_000;

const variants = new Map<string, Promise<CataloguePart[]>>();

/** Throws when it is not the file that the catalogue describes. */
export async function downloadPart(
  part: CataloguePart,
  signal: AbortSignal,
): Promise<File> {
  if (part.fileSize > MAX_FILE_SIZE) {
    throw new Error('This file is too large.');
  }
  const error = 'The file of this part could not be downloaded. Try later.';
  const file = await request(part.fileUrl, {
    error,
    read: async (response) => response.blob(),
    signal,
    timeoutMs: FILE_TIMEOUT_MS,
  });
  const hash = new Uint8Array(
    await crypto.subtle.digest('SHA-256', await file.arrayBuffer()),
  );

  if (
    [...hash].map((byte) => byte.toString(16).padStart(2, '0')).join('') !==
    part.sha256
  ) {
    throw new Error(error);
  }
  signal.throwIfAborted();

  return new File([file], `${getPartName(part)}.step`);
}

/** Its preview, made of triangles. */
export async function downloadShape(
  url: string,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  return request(url, {
    read: async (response) => response.arrayBuffer(),
    signal,
    timeoutMs: FILE_TIMEOUT_MS,
  });
}

/** All the sizes of the product that a part is one of, given by its id when only that is known. */
export async function getVariants(
  partOrId: CataloguePart | string,
): Promise<CataloguePart[]> {
  const part =
    typeof partOrId === 'string' ? await getPart(partOrId) : partOrId;
  const key = getProductKey(part);
  const result = variants.get(key) ?? fetchVariants(part);
  variants.set(key, result);

  try {
    return await result;
  } catch (error) {
    variants.delete(key);
    throw error;
  }
}

/** The pages start from 1. */
export async function searchParts(
  query: string,
  kind: PartKind,
  page: number,
  signal: AbortSignal,
): Promise<ReturnType<typeof parsePage>> {
  return requestPage(
    { ...kind.filters, page: String(page), q: normaliseQuery(query) },
    signal,
  );
}

async function fetchVariants(part: CataloguePart): Promise<CataloguePart[]> {
  const { family } = part;
  const key = getProductKey(part);
  const parts: CataloguePart[] = [];
  let hasNextPage = family !== '';

  for (let page = 1; hasNextPage; page++) {
    const result = await requestPage({ family, page: String(page) });
    parts.push(...result.parts.filter((other) => getProductKey(other) === key));
    ({ hasNextPage } = result);
  }
  return parts.length > 0 ? parts : [part];
}

async function getPart(id: string): Promise<CataloguePart> {
  const error = 'This part was not found in the catalogue. Try later.';
  const part = parsePart(
    await request(`${API_URL}/${id}`, { error, read: readJSON }),
  );

  if (!part) {
    throw new Error(error);
  }
  return part;
}

/** The catalogue looks for each word, and writes the sizes like "M3 x 12". */
function normaliseQuery(query: string): string {
  return query
    .replaceAll('×', 'x')
    .replaceAll(/\b(m\d+(?:\.\d+)?)\s*x\s*(?=\d)/gi, '$1 x ')
    .trim();
}

async function readJSON(response: Response): Promise<unknown> {
  return response.json();
}

async function request<Content>(
  url: string,
  {
    error = 'The catalogue does not answer. Try later.',
    read,
    signal,
    timeoutMs = TIMEOUT_MS,
  }: RequestOptions<Content>,
): Promise<Content> {
  const timeout = AbortSignal.timeout(timeoutMs);

  try {
    const response = await fetch(url, {
      credentials: 'omit',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });

    if (
      response.ok &&
      Number(response.headers.get('Content-Length')) <= MAX_FILE_SIZE
    ) {
      return await read(response);
    }
  } catch {
    signal?.throwIfAborted();
  }
  throw new Error(error);
}

async function requestPage(
  filters: Record<string, string>,
  signal?: AbortSignal,
): Promise<ReturnType<typeof parsePage>> {
  return parsePage(
    await request(
      `${API_URL}?${new URLSearchParams({ ...filters, pageSize: PAGE_SIZE }).toString()}`,
      { read: readJSON, signal },
    ),
  );
}
