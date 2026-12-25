import { describe, expect, it } from 'vitest';

import { type RedditPost } from '../interfaces/RedditPost';
import { type ScreenPage } from '../types/ScreenPage';
import { type TerminalData, type TerminalState } from '../types/Terminal';
import { createPage } from './createPage';
import { getCommentsPages, getListPages } from './layout';
import { initialTerminalState } from './reduceTerminal';

describe('createPage', () => {
  const grids = [
    { columns: 40, rows: 25 },
    { columns: 30, rows: 28 },
  ];
  const image = { photoUrl: 'photo', thumbnailUrl: 'thumbnail' };
  const words = 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed ';

  function createPost(titleLength: number, images: number, text = '') {
    return {
      author: 'u/a_very_long_author_na',
      id: 'id',
      images: Array.from({ length: images }, () => image),
      numComments: 12345,
      permalink: '/r/test',
      score: 123456,
      since: '11 months ago',
      subreddit: 'r/test',
      text,
      title: words.repeat(6).slice(0, titleLength).trim(),
    } satisfies RedditPost;
  }

  const posts = [8, 40, 75, 110, 150, 190, 230, 265, 300].flatMap((length) => [
    createPost(length, 0),
    createPost(length, 1),
    createPost(length, 3, words.repeat(20)),
    createPost(length, 0, words.repeat(20)),
  ]);
  const comments = Array.from({ length: 20 }, (_, index) => ({
    author: 'u/someone',
    depth: index % 4,
    score: index,
    since: 'a day ago',
    text: words.repeat(index % 5),
  }));

  /** Texts and pictures out of their button or screen, or over one another. */
  function findMisplaced(
    { buttons, field, picture, texts }: ScreenPage,
    { columns, rows }: { columns: number; rows: number },
  ): string[] {
    const cells = new Set<string>();
    const boxes = [
      ...texts.map((text) => ({ ...text, maxX: columns })),
      ...buttons.flatMap(({ texts: buttonTexts, width, x, y }) =>
        buttonTexts.map((text) => ({
          ...text,
          maxX: x + width,
          x: x + text.x,
          y: y + text.y,
        })),
      ),
    ].flatMap(({ maxX, size, text, x, y }) =>
      text.split('\n').map((line, index) => ({
        height: size ? 2 : 1,
        maxX,
        text: line,
        width: line.trimEnd().length * (size === 'double' ? 2 : 1),
        x,
        y: y + index * (size ? 2 : 1),
      })),
    );

    if (picture) {
      const { columns: width, rows: height, x, y } = picture;
      boxes.push({ height, maxX: columns, text: 'picture', width, x, y });
    }
    if (field) {
      const { length: width, x, y } = field;
      boxes.push({ height: 1, maxX: columns, text: 'field', width, x, y });
    }

    return boxes
      .filter(({ height, maxX, width, x, y }) => {
        let isMisplaced = x + width > maxX || y + height > rows;

        for (let row = y; row < y + height; row++) {
          for (let column = x; column < x + width; column++) {
            isMisplaced ||= cells.has(`${column},${row}`);
            cells.add(`${column},${row}`);
          }
        }
        return isMisplaced;
      })
      .map(({ text, x, y }) => `${text} (${x}, ${y})`);
  }

  function draw(
    state: Partial<TerminalState>,
    data: TerminalData,
    grid: (typeof grids)[number],
  ) {
    return createPage({ ...initialTerminalState, ...state }, data, grid);
  }

  it.each(grids)('keeps everything in its place on %o', (grid) => {
    const states: Partial<TerminalState>[] = [
      { page: 'guide' },
      { page: 'kiosk' },
      ...getListPages(posts, grid).map((firstPost) => ({
        firstPost,
        page: 'list' as const,
      })),
      ...posts.flatMap((post, postIndex) => [
        { page: 'post' as const, postIndex },
        { imageIndex: 0, page: 'post' as const, postIndex },
        { imageIndex: 2, page: 'post' as const, postIndex },
        ...getCommentsPages(post, comments, grid).map((_, commentsPage) => ({
          commentsPage,
          page: 'comments' as const,
          postIndex,
        })),
      ]),
    ];

    for (const state of states) {
      const page = draw(state, { comments, posts }, grid);

      expect({ misplaced: findMisplaced(page, grid), state }).toEqual({
        misplaced: [],
        state,
      });
    }
  });

  it.each(grids)('says why the line is cut on %o', (grid) => {
    const page = draw(
      { page: 'list', subreddit: 'r/a_subreddit_that_is_lo' },
      { error: 'missing' },
      grid,
    );

    expect(findMisplaced(page, grid)).toEqual([]);
    expect(page.phone).toBeDefined();
    expect(page.texts.map(({ text }) => text).join(' ')).toContain('private');
  });
});
