import { describe, expect, it } from 'vitest';

import { type RedditPost } from '../interfaces/RedditPost';
import {
  type TerminalAction,
  type TerminalData,
  type TerminalState,
} from '../types/Terminal';
import { initialTerminalState, reduceTerminal } from './reduceTerminal';

describe('reduceTerminal', () => {
  const grid = { columns: 40, rows: 25 };
  const image = { photoUrl: 'photo', thumbnailUrl: 'thumbnail' };
  const posts = Array.from({ length: 30 }, (_, index): RedditPost => ({
    author: 'u/someone',
    id: String(index),
    images: index === 2 ? [image, image] : [],
    numComments: 1,
    permalink: '',
    score: 1,
    since: 'a day ago',
    subreddit: 'r/aww',
    text: '',
    title: `Post ${index}`,
  }));

  function play(
    actions: (string | TerminalAction)[],
    data: TerminalData = { comments: [], posts },
    state: TerminalState = initialTerminalState,
  ) {
    return actions
      .flatMap((action): TerminalAction[] =>
        typeof action === 'string'
          ? Array.from(action, (character) => ({ character, type: 'type' }))
          : [action],
      )
      .reduce(
        (current, action) => reduceTerminal(current, action, data, grid),
        state,
      );
  }

  const envoi = { type: 'envoi' } as const;
  const loupe = { type: 'loupe' } as const;
  const retour = { type: 'retour' } as const;
  const sommaire = { type: 'sommaire' } as const;
  const suite = { type: 'suite' } as const;

  it.each([
    ['2', 'r/aww'],
    ['CRAPPYDESIGN', 'r/CrappyDesign'],
    ['EARTHPORN', 'r/earthporn'],
  ])('dials %s', (code, subreddit) => {
    expect(play([code, envoi])).toMatchObject({
      entry: '',
      page: 'list',
      subreddit,
    });
  });

  it('goes from the list to a post, to its comments, and back', () => {
    const post = play(['2', envoi, '3', envoi]);
    const comments = play([envoi], undefined, post);

    expect(post).toMatchObject({ page: 'post', postIndex: 2 });
    expect(comments.page).toBe('comments');
    expect(play([sommaire], undefined, comments).page).toBe('post');
    expect(play([sommaire, sommaire], undefined, comments).page).toBe('list');
    expect(play([sommaire, sommaire, sommaire], undefined, comments).page).toBe(
      'kiosk',
    );
  });

  it('turns the pages of the list, up to both ends', () => {
    const list = play(['2', envoi]);
    const next = play([suite], undefined, list);

    expect(next.firstPost).toBeGreaterThan(0);
    expect(play([retour], undefined, next).firstPost).toBe(0);
    expect(play([retour], undefined, list).message).toBe('First page');
    expect(
      play(
        Array.from({ length: 9 }, () => suite),
        undefined,
        list,
      ).message,
    ).toBe('Last page');
  });

  it('comes back to the page of the list that holds the post', () => {
    const state = play(['2', envoi, '29', envoi, sommaire]);

    expect(state.firstPost).toBeGreaterThan(10);
    expect(state.firstPost).toBeLessThanOrEqual(28);
  });

  it('shows the photos one by one, then the page', () => {
    const post = play(['2', envoi, '3', envoi]);

    expect(play([loupe], undefined, post).imageIndex).toBe(0);
    expect(play([loupe, loupe], undefined, post).imageIndex).toBe(1);
    expect(play([loupe, loupe, loupe], undefined, post).imageIndex).toBe(
      undefined,
    );
  });

  it('refuses what a page does not take', () => {
    expect(play([envoi]).message).toBe('Type a code or a number');
    expect(play(['2', envoi, 'A']).message).toBe('Digits only');
    expect(play(['2', envoi, '88', envoi]).message).toBe('No post 88');
    expect(play([loupe]).message).toBe('Open a post first');
  });

  it('dials again when the line is cut', () => {
    const list = play(['XYZ', envoi]);
    const again = play([envoi], { error: 'missing' }, list);

    expect(again).toMatchObject({ page: 'list', subreddit: 'r/xyz' });
    expect(again.drawCount).toBe(list.drawCount + 1);
  });
});
