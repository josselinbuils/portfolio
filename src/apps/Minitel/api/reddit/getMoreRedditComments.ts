import { type Request } from 'express';

import { HTTP_BAD_REQUEST } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';
import { noop } from '@/platform/utils/noop';

import { type MinitelThread } from '../../interfaces/MinitelComment';
import { MORE_COMMENTS_MAX } from '../../sites';
import { remember } from '../../utils/remember';
import { checkPost } from './utils/checkPost';
import { fetchReddit } from './utils/fetchReddit';
import { formatComments } from './utils/formatComments';
import { nestComments } from './utils/nestComments';
import {
  type RedditApiPost,
  type RedditApiThread,
  type RedditListing,
} from './utils/RedditListing';

const ID = /^[\da-z]{1,12}$/;

type MoreChildren = {
  json: { data: { things: RedditApiThread['data']['children'] } };
};

let lastRequest: Promise<unknown> = Promise.resolve();

/** Gives the comments of some ids that the first answer left out, with their replies. */
export async function getMoreRedditComments(
  req: Request,
): Promise<MinitelThread> {
  const { ids } = req.query;
  const postId = req.params.id as string;
  const commentIds = typeof ids === 'string' ? ids.split(',') : [];

  if (
    commentIds.length === 0 ||
    commentIds.length > MORE_COMMENTS_MAX ||
    ![postId, ...commentIds].every((id) => ID.test(id))
  ) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid ids');
  }
  const postName = `t3_${postId}`;

  checkPost(
    await remember(postName, () =>
      fetchReddit<RedditListing<RedditApiPost>>('/api/info', { id: postName }),
    ),
  );

  const { json } = await fetchMoreChildren(postName, commentIds);

  return formatComments(
    nestComments(
      // The ids could be the ones of another post
      json.data.things.filter(
        ({ data }) => 'children' in data || data.link_id === postName,
      ),
    ),
  );
}

/** Reddit refuses to answer several of these requests at once. */
function fetchMoreChildren(
  postName: string,
  ids: string[],
): Promise<MoreChildren> {
  const request = lastRequest.then(() =>
    fetchReddit<MoreChildren>('/api/morechildren', {
      api_type: 'json',
      children: ids.join(','),
      link_id: postName,
      sort: 'top',
    }),
  );
  lastRequest = request.catch(noop);
  return request;
}
