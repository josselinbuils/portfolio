import { type MinitelPost } from '../../interfaces/MinitelPost';

/** The links come from the visitors of the sites, so only the ones to web pages are kept. */
export function getLink(url = ''): MinitelPost['link'] {
  return /^https?:/.test(url) && URL.canParse(url)
    ? { site: new URL(url).hostname.replace(/^www\./, ''), url }
    : undefined;
}
