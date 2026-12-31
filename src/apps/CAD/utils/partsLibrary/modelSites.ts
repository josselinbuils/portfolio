/** The words come at the end of the address. */
export const MODEL_SITES = [
  {
    name: 'MakerWorld',
    searchUrl: 'https://makerworld.com/en/search/models?keyword=',
  },
  {
    name: 'Printables',
    searchUrl: 'https://www.printables.com/search/models?q=',
  },
  {
    name: 'Thingiverse',
    searchUrl: 'https://www.thingiverse.com/search?q=',
  },
  {
    name: 'MyMiniFactory',
    searchUrl: 'https://www.myminifactory.com/search/?query=',
  },
  { name: 'Cults3D', searchUrl: 'https://cults3d.com/en/search?q=' },
  { name: 'Thangs', searchUrl: 'https://thangs.com/search/' },
  {
    // Only the models that have a STEP or IGES file
    name: 'GrabCAD',
    searchUrl: 'https://grabcad.com/library?softwares=step-slash-iges&query=',
  },
  {
    name: 'CGTrader',
    searchUrl: 'https://www.cgtrader.com/3d-models?keywords=',
  },
];

/** The home page when there is nothing to search. */
export function getSearchUrl(searchUrl: string, query: string): string {
  const words = query.trim();

  return words
    ? `${searchUrl}${encodeURIComponent(words)}`
    : new URL(searchUrl).origin;
}

/** The domain of the sites that are not known. */
export function getSiteName(url: string): string {
  const domain = getDomain(url);

  return (
    MODEL_SITES.find(({ searchUrl }) => getDomain(searchUrl) === domain)
      ?.name ?? domain
  );
}

function getDomain(url: string): string {
  return new URL(url).hostname.replace(/^www\./, '');
}
