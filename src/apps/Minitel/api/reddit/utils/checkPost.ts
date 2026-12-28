import { HTTP_NOT_FOUND } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { type RedditApiPost, type RedditListing } from './RedditListing';

/** Any post can be asked for, so the adult ones are refused. */
export function checkPost(listing: RedditListing<RedditApiPost>): void {
  if (listing.data.children.at(0)?.data.over_18 !== false) {
    throw new HttpError(HTTP_NOT_FOUND, 'Unknown post or adult content');
  }
}
