import { useState } from 'preact/hooks';

import {
  initialTerminalState,
  reduceTerminal,
} from '../helpers/reduceTerminal';
import { type RedditComment } from '../interfaces/RedditComment';
import { type RedditPost } from '../interfaces/RedditPost';
import {
  type Grid,
  type TerminalAction,
  type TerminalData,
  type TerminalState,
} from '../types/Terminal';
import { useReddit } from './useReddit';

const REDDIT_URL = 'https://www.reddit.com';

export function useTerminal(grid: Grid): {
  data: TerminalData;
  onAction: (action: TerminalAction) => void;
  state: TerminalState;
} {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(initialTerminalState);
  const { filter, page, postIndex, subreddit } = state;
  const { data: posts, error: postsError } = useReddit<RedditPost[]>(
    `${subreddit}/${filter}`,
    attempt,
  );
  const post = posts?.[postIndex];
  const { data: comments, error: commentsError } = useReddit<RedditComment[]>(
    page === 'comments' && post
      ? `${post.subreddit}/comments/${post.id}`
      : undefined,
    attempt,
  );
  const data = { comments, error: postsError ?? commentsError, posts };

  return {
    data,
    onAction: (action) => {
      if (data.error && ['envoi', 'repetition'].includes(action.type)) {
        setAttempt(attempt + 1);
      } else if (action.type === 'envoi' && page === 'comments' && post) {
        window.open(`${REDDIT_URL}${post.permalink}`, '_blank', 'noreferrer');
      }
      setState(reduceTerminal(state, action, data, grid));
    },
    state,
  };
}
