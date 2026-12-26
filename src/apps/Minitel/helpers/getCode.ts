import { type PostListId, type SearchId } from '../sites';

/** What to dial to open a list, or the first one of its site for Hacker News. */
export function getCode(list: PostListId | SearchId): string {
  if ('site' in list) {
    return list.site === 'reddit' ? list.section : list.site;
  }
  return list.words;
}
