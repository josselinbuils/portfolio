import { type RedditApiThread } from './RedditListing';

type Things = RedditApiThread['data']['children'];

/** Puts the replies in their parents, which Reddit gives before them in a flat list. */
export function nestComments(things: Things): RedditApiThread {
  const roots: Things = [];
  const repliesByName = new Map<string, Things>();

  for (const { data } of things) {
    const siblings = repliesByName.get(data.parent_id) ?? roots;

    if ('children' in data) {
      siblings.push({ data });
      continue;
    }
    const children: Things = [];

    repliesByName.set(`t1_${data.id}`, children);
    siblings.push({ data: { ...data, replies: { data: { children } } } });
  }
  return { data: { children: roots } };
}
