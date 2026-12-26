import { type Request } from 'express';

import { HTTP_BAD_REQUEST } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { WORDS_MAX_LENGTH } from '../../sites';

/** Words to search on a site. */
export function getWords({ query: { words } }: Request): string {
  if (
    typeof words !== 'string' ||
    !words.trim() ||
    words.length > WORDS_MAX_LENGTH
  ) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid words');
  }
  return words;
}
