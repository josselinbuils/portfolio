import { createListId, type PostListId } from '../sites';

/** What a code opens: the contents, a site or, by default, a subreddit. */
export function findList(code: string): PostListId | undefined {
  const name = code.toLowerCase();

  switch (name) {
    case 'hackernews':
    case 'hn':
      return createListId('hackernews');
    case 'minitel':
      return;
    case 'reddit':
      return createListId('reddit');
    default:
      return createListId('reddit', name);
  }
}
