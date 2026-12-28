import { type Request } from 'express';

import { config } from '@/platform/api/config';
import { HTTP_BAD_REQUEST } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { SEARCH_MAX_LENGTH } from '../constants';
import { type Music } from '../interfaces/Music';
import { JAMENDO_BOOSTS } from './interfaces/JamendoBoost';
import { JAMENDO_ORDERS } from './interfaces/JamendoOrder';
import { type JamendoTrackParameters } from './interfaces/JamendoTrackParameters';
import { formatTracks } from './utils/formatTracks';
import { requestJamendoAPI } from './utils/requestJamendoAPI';

const TAG_REGEX = /^[\w-]+$/;

export async function getTracks(req: Request): Promise<Music[]> {
  const { order, search, tag } = req.query;

  const jamendoParameters: JamendoTrackParameters = {
    audioformat: 'mp32',
    client_id: config.jamendo.clientId,
    format: 'json',
    imagesize: 130,
    limit: '50',
  };

  if (tag !== undefined) {
    if (typeof tag !== 'string' || !TAG_REGEX.test(tag)) {
      throw new HttpError(HTTP_BAD_REQUEST, 'Invalid tag');
    }
    jamendoParameters.tags = tag;
  }

  if (search !== undefined) {
    if (
      typeof search !== 'string' ||
      search.trim() === '' ||
      search.length > SEARCH_MAX_LENGTH
    ) {
      throw new HttpError(HTTP_BAD_REQUEST, 'Invalid search');
    }
    jamendoParameters.search = matchAllWords(search);
    // Jamendo leaves the singles out by default
    jamendoParameters.type = 'single albumtrack';
  }

  if (order !== undefined) {
    // An order would replace the relevance of the tags, which boost only
    // weights. It accepts fewer values, and gives another list at each request.
    if (tag === undefined) {
      jamendoParameters.order = parseEnum(order, JAMENDO_ORDERS, 'order');
    } else {
      jamendoParameters.boost = parseEnum(order, JAMENDO_BOOSTS, 'order');
    }
  }

  return formatTracks(await requestJamendoAPI('/tracks', jamendoParameters));
}

/** Jamendo looks for any of the words otherwise. */
function matchAllWords(search: string): string {
  const words = search
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}'’]+/gu)
    ?.filter((word) => word !== 'and' && word !== 'or');

  return words?.length ? words.join(' AND ') : search;
}

function parseEnum<T extends string>(
  value: unknown,
  allowedValues: readonly T[],
  name: string,
): T {
  if (!allowedValues.includes(value as T)) {
    throw new HttpError(
      HTTP_BAD_REQUEST,
      `Invalid ${name}, expected one of: ${allowedValues.join(', ')}`,
    );
  }
  return value as T;
}
