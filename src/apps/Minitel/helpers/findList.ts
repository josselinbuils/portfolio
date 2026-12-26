import { createListId, type PostListId, type SearchId } from '../sites';

const SUBREDDIT = /^\w{1,21}$/;

/** What a code opens: the contents, a site, a subreddit or a search of its words. */
export function findList(code: string): PostListId | SearchId | undefined {
  const name = code.trim().toLowerCase();

  switch (name) {
    case 'hacker news':
    case 'hackernews':
    case 'hn':
      return createListId('hackernews');
    case 'minitel':
      return;
    case 'reddit':
      return createListId('reddit');
    default:
      return SUBREDDIT.test(name)
        ? createListId('reddit', name)
        : { words: name };
  }
}
