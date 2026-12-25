import { type MinitelPost } from '../../../interfaces/MinitelPost';
import { formatSince } from '../../utils/formatSince';
import { type HackerNewsItem } from './fetchHackerNews';
import { htmlToText } from './htmlToText';

export function formatPosts(items: (HackerNewsItem | null)[]): MinitelPost[] {
  return items
    .filter((item) => item !== null)
    .filter(({ dead, deleted, title }) => !dead && !deleted && title)
    .map((item) => ({
      author: item.by ?? '',
      commentsPath: `hackernews/comments/${item.id}`,
      id: String(item.id),
      images: [],
      link: getLink(item.url),
      numComments: item.descendants ?? 0,
      place: 'Hacker News',
      // The one of the job offers means nothing
      score: item.type === 'job' ? undefined : item.score,
      since: formatSince(item.time),
      text: htmlToText(item.text ?? ''),
      title: item.title ?? '',
      url: `https://news.ycombinator.com/item?id=${item.id}`,
    }));
}

function getLink(url = ''): MinitelPost['link'] {
  return /^https?:/.test(url) && URL.canParse(url)
    ? { site: new URL(url).hostname.replace(/^www\./, ''), url }
    : undefined;
}
