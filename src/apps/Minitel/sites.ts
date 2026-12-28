export type ListFilter = 'hot' | 'top';

/** List of posts of a site. */
export type PostListId = {
  filter?: ListFilter;
  section: string;
  site: SiteId;
  /** What the posts of the section "search" match. */
  words?: string;
};

/** Posts of all the sites that match some words. */
export type SearchId = { words: string };

export type SiteId = 'hackernews' | 'reddit';

type Site = {
  about: string;
  name: string;
  sections: string[];
};

/** Comments asked by their ids in one request. */
export const MORE_COMMENTS_MAX = 100;

export const SITE_IDS: SiteId[] = ['reddit', 'hackernews'];

export const SITES: Record<SiteId, Site> = {
  hackernews: {
    about: 'articles',
    name: 'Hacker News',
    sections: ['Top', 'New', 'Best', 'Ask', 'Show', 'Jobs'],
  },
  reddit: {
    about: 'pictures',
    name: 'Reddit',
    sections: [
      'popular',
      'aww',
      'CrappyDesign',
      'evilbuildings',
      'ProgrammerHumor',
      'todayilearned',
    ],
  },
};

export const WORDS_MAX_LENGTH = 100;

/** By default, the first section of the site. */
export function createListId(
  site: SiteId,
  section = SITES[site].sections[0],
): PostListId {
  return { section, site, ...(site === 'reddit' && { filter: 'hot' }) };
}
