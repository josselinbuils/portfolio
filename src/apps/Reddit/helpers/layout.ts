import { type RedditComment } from '../interfaces/RedditComment';
import { type RedditPost } from '../interfaces/RedditPost';
import { type ScreenText } from '../types/ScreenPage';
import { type Grid } from '../types/Terminal';
import { formatNumber, wrapText } from './text';

const COMMENTS_MARGIN = 7;
const LIST_MARGIN = 8;
const REPLY_INDENT = 2;

type CommentLine = Pick<ScreenText, 'color' | 'text' | 'x'>;

/** Number of posts that fit in some rows, at least one. */
export function countFittingPosts(
  posts: RedditPost[],
  from: number,
  columns: number,
  rows: number,
): number {
  let count = 0;

  for (const post of posts.slice(from)) {
    rows -= getPostHeight(post, columns);

    if (rows < 0) {
      break;
    }
    count++;
  }
  return Math.max(1, count);
}

/** The whole text of the post, then its comments, cut into pages. */
export function getCommentsPages(
  { text }: RedditPost,
  comments: RedditComment[],
  { columns, rows }: Grid,
): CommentLine[][] {
  const lines: CommentLine[] = [];

  function add(content: string, depth: number, color?: ScreenText['color']) {
    const x = 1 + depth * REPLY_INDENT;

    for (const line of wrapText(content, columns - 1 - x)) {
      lines.push({ color, text: line, x });
    }
  }

  if (text !== '') {
    add(text, 0);
    add('', 0);
  }
  for (const { author, depth, score, since, text: comment } of comments) {
    add(`${author}, ${formatNumber(score)}, ${since}`, depth, 'green');
    add(comment, depth);
    add('', 0);
  }
  if (comments.length === 0) {
    add('Nobody has written here yet.', 0, 'cyan');
  }

  const pageRows = rows - COMMENTS_MARGIN;

  return Array.from(
    { length: Math.ceil(lines.length / pageRows) },
    (_, index) => lines.slice(index * pageRows, (index + 1) * pageRows),
  );
}

/** Index of the first post of every page of the list. */
export function getListPages(
  posts: RedditPost[],
  { columns, rows }: Grid,
): number[] {
  const pages: number[] = [];

  for (
    let from = 0;
    from < posts.length;
    from += countFittingPosts(posts, from, columns, rows - LIST_MARGIN)
  ) {
    pages.push(from);
  }
  return pages;
}

/** The narrow screen has a line for the score and one between two posts. */
export function getPostHeight(post: RedditPost, columns: number): number {
  return getTitleLines(post, columns).length + (isNarrow(columns) ? 2 : 0);
}

/** On the wide screen, the last line keeps some room for the score. */
export function getTitleLines(
  { score, title }: RedditPost,
  columns: number,
): string[] {
  const width = columns - 5;
  const lines = wrapText(title, width);
  const lastWidth = width - formatNumber(score).length - 2;

  if (isNarrow(columns) || (lines.at(-1) ?? '').length <= lastWidth) {
    return lines;
  }
  const narrowLines = wrapText(title, lastWidth);

  return narrowLines.length <= lines.length + 1 ? narrowLines : [...lines, ''];
}

export function isNarrow(columns: number): boolean {
  return columns < 40;
}
