import { subreddits } from '../subreddits';
import {
  type Grid,
  type TerminalAction,
  type TerminalData,
  type TerminalState,
} from '../types/Terminal';
import { getCommentsPages, getListPages } from './layout';
import { getCode } from './text';

/** Longest name of a subreddit. */
export const CODE_MAX_LENGTH = 21;
export const POST_NUMBER_MAX_LENGTH = 2;

export const initialTerminalState: TerminalState = {
  commentsPage: 0,
  drawCount: 0,
  entry: '',
  filter: 'hot',
  firstPost: 0,
  guideOrigin: 'kiosk',
  isDrawing: true,
  message: '',
  page: 'kiosk',
  postIndex: 0,
  subreddit: subreddits[0].name,
};

/** Answers to the keys of the terminal. */
export function reduceTerminal(
  state: TerminalState,
  action: TerminalAction,
  { comments = [], error, posts = [] }: TerminalData,
  grid: Grid,
): TerminalState {
  const { page } = state;
  const isCut = error !== undefined && page !== 'kiosk' && page !== 'guide';

  function draw(change: Partial<TerminalState>): TerminalState {
    return {
      ...state,
      drawCount: state.drawCount + 1,
      entry: '',
      imageIndex: undefined,
      isDrawing: true,
      message: '',
      ...change,
    };
  }

  function edit(entry: string): TerminalState {
    return { ...state, entry, isDrawing: false, message: '' };
  }

  function openSubreddit(subreddit: string): TerminalState {
    return draw({ filter: 'hot', firstPost: 0, page: 'list', subreddit });
  }

  function say(message: string): TerminalState {
    return { ...state, isDrawing: false, message };
  }

  function send(): TerminalState {
    const entry = state.entry.trim();

    if (page === 'guide') {
      return draw({ page: state.guideOrigin });
    }
    if (page === 'kiosk') {
      if (entry === '') {
        return say('Type a code or a number');
      }
      const known = subreddits.find(
        ({ name }, index) =>
          entry === getCode(name) || entry === String(index + 1),
      );

      return openSubreddit(known?.name ?? `r/${entry.toLowerCase()}`);
    }
    if (page === 'list') {
      const postIndex = Number(entry) - 1;

      if (entry === '') {
        return say('Type a number');
      }
      return posts[postIndex]
        ? draw({ page: 'post', postIndex })
        : say(`No post ${entry}`);
    }
    return page === 'post' && posts[state.postIndex]
      ? draw({ commentsPage: 0, page: 'comments' })
      : say('');
  }

  function turnPage(step: -1 | 1): TerminalState {
    const end = step < 0 ? 'First' : 'Last';

    if (isCut || page === 'guide' || page === 'kiosk') {
      return say('No other page');
    }
    if (page === 'post') {
      const postIndex = state.postIndex + step;
      return posts[postIndex] ? draw({ postIndex }) : say(`${end} post`);
    }
    if (page === 'comments') {
      const commentsPage = state.commentsPage + step;
      const pages = getCommentsPages(posts[state.postIndex], comments, grid);

      return pages[commentsPage] ? draw({ commentsPage }) : say(`${end} page`);
    }
    const pages = getListPages(posts, grid);
    const index = pages.findLastIndex((from) => from <= state.firstPost) + step;

    return index in pages
      ? draw({ firstPost: pages[index] })
      : say(`${end} page`);
  }

  switch (action.type) {
    case 'annulation':
      return edit('');

    case 'connexion':
      return draw({ message: 'Line closed', page: 'kiosk' });

    case 'correction':
      return edit(state.entry.slice(0, -1));

    case 'endDrawing':
      return state.isDrawing ? { ...state, isDrawing: false } : state;

    case 'envoi':
      return isCut ? draw({}) : send();

    case 'guide':
      return page === 'guide'
        ? draw({ page: state.guideOrigin })
        : draw({ guideOrigin: page, page: 'guide' });

    case 'loupe': {
      const count = posts[state.postIndex]?.images.length ?? 0;
      const imageIndex = (state.imageIndex ?? -1) + 1;

      if (page !== 'post' || isCut) {
        return say('Open a post first');
      }
      if (count === 0) {
        return say('No picture here');
      }
      return {
        ...say(''),
        imageIndex: imageIndex < count ? imageIndex : undefined,
      };
    }

    case 'openPost':
      return draw({ page: 'post', postIndex: action.index });

    case 'openSubreddit':
      return openSubreddit(action.subreddit);

    case 'repetition':
      return draw({ entry: state.entry });

    case 'retour':
      return turnPage(-1);

    case 'sommaire':
      if (page === 'guide') {
        return draw({ page: state.guideOrigin });
      }
      if (page === 'comments') {
        return draw({ page: 'post' });
      }
      if (page === 'post' && !isCut) {
        const firstPost =
          getListPages(posts, grid).findLast(
            (from) => from <= state.postIndex,
          ) ?? 0;

        return draw({ firstPost, page: 'list' });
      }
      return page === 'kiosk'
        ? say('This is the kiosk')
        : draw({ page: 'kiosk' });

    case 'sort':
      return draw({ filter: action.filter, firstPost: 0 });

    case 'suite':
      return turnPage(1);

    case 'type':
      if (page === 'kiosk') {
        return edit((state.entry + action.character).slice(0, CODE_MAX_LENGTH));
      }
      if (page !== 'list' || isCut) {
        return say('Nothing to type here');
      }
      return /\d/.test(action.character)
        ? edit(
            (state.entry + action.character).slice(0, POST_NUMBER_MAX_LENGTH),
          )
        : say('Digits only');
  }
}
