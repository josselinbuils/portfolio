import { type Request } from 'express';

import { HTTP_BAD_REQUEST, HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

const HOSTS = ['external-preview.redd.it', 'preview.redd.it'];
const MAX_BYTES = 1024 ** 2;

/**
 * Gives a Reddit thumbnail as a data URL: Reddit does not allow other sites to
 * read the pixels of its images.
 */
export async function getThumbnail(req: Request): Promise<string> {
  const { url: source } = req.query;
  const url = typeof source === 'string' ? URL.parse(source) : null;

  if (url?.protocol !== 'https:' || !HOSTS.includes(url.host)) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid thumbnail URL');
  }

  const response = await fetch(url, { redirect: 'error' });
  const type = response.headers.get('content-type') ?? '';
  const size = Number(response.headers.get('content-length') ?? 0);

  if (!response.ok || !type.startsWith('image/') || size > MAX_BYTES) {
    await response.body?.cancel();
    throw new HttpError(HTTP_NOT_FOUND, 'Thumbnail not found');
  }
  const bytes = Buffer.from(await response.arrayBuffer());

  return `data:${type};base64,${bytes.toString('base64')}`;
}
