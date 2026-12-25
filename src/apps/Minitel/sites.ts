export type ListFilter = 'hot' | 'top';

/** List of posts of a site. */
export type PostListId = {
  filter?: ListFilter;
  section: string;
  site: SiteId;
};

export type SiteId = 'hackernews' | 'reddit';

type Site = {
  about: string;
  name: string;
  sections: string[];
};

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

/** By default, the first section of the site. */
export function createListId(
  site: SiteId,
  section = SITES[site].sections[0],
): PostListId {
  return { section, site, ...(site === 'reddit' && { filter: 'hot' }) };
}
