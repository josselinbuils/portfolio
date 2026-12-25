import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { formatCount } from '../../helpers/formatCount';
import { type RedditFilter } from '../../interfaces/RedditFilter';
import { type RedditPost } from '../../interfaces/RedditPost';
import { subreddits } from '../../subreddits';
import { LineCut } from '../LineCut/LineCut';
import classes from './PostList.module.css';

const FILTERS = { hot: 'Hot', top: 'Top of all time' };

type PostListProps = {
  error?: 'missing' | 'unavailable';
  filter: RedditFilter;
  /** The list stays behind the open post, to come back to the same place. */
  isBehind: boolean;
  onOpenPost: (index: number) => void;
  onOpenSubreddit: (subreddit: string, filter: RedditFilter) => void;
  onRetry: () => void;
  /** Index of the last post opened. */
  postIndex: number;
  posts?: RedditPost[];
  subreddit: string;
};

export const PostList: FunctionComponent<PostListProps> = ({
  error,
  filter,
  isBehind,
  onOpenPost,
  onOpenSubreddit,
  onRetry,
  postIndex,
  posts,
  subreddit,
}) => {
  const lastTileRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isBehind) {
      (lastTileRef.current ?? listRef.current)?.focus();
    }
  }, [isBehind]);

  return (
    <div
      className={classes.postList}
      inert={isBehind}
      ref={listRef}
      tabIndex={-1}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const code = new FormData(event.currentTarget).get('code') as string;
          onOpenSubreddit(code.toLowerCase(), 'hot');
        }}
      >
        <label htmlFor="reddit-code">3615</label>
        <input
          autoComplete="off"
          defaultValue={subreddit}
          enterKeyHint="go"
          id="reddit-code"
          maxLength={21}
          name="code"
          onFocus={(event) => event.currentTarget.select()}
          pattern="\w+"
          required
          spellcheck={false}
          title="Name of a subreddit"
        />
        <button type="submit">Go</button>
      </form>
      <div className={classes.menu}>
        <nav>
          {subreddits.map((name) => (
            <button
              aria-pressed={name.toLowerCase() === subreddit.toLowerCase()}
              key={name}
              onClick={() => onOpenSubreddit(name, 'hot')}
              type="button"
            >
              {name}
            </button>
          ))}
        </nav>
        <nav className={classes.filters}>
          {(['hot', 'top'] as const).map((name) => (
            <button
              aria-pressed={name === filter}
              key={name}
              onClick={() => onOpenSubreddit(subreddit, name)}
              type="button"
            >
              {FILTERS[name]}
            </button>
          ))}
        </nav>
      </div>
      {error && (
        <LineCut
          onRetry={onRetry}
          reason={
            error === 'missing'
              ? `${subreddit} does not exist, or is private.`
              : `${subreddit} does not answer.`
          }
        />
      )}
      {!error && !posts && <p className={classes.dialling}>Dialling</p>}
      {posts && (
        <ul className={classes.tiles}>
          {posts.map(({ id, images, score, title }, index) => (
            <li key={id}>
              <button
                className={classes.tile}
                onClick={() => onOpenPost(index)}
                ref={index === postIndex ? lastTileRef : undefined}
                type="button"
              >
                <span className={classes.picture}>
                  {images.length > 0 ? (
                    <img alt="" loading="lazy" src={images[0].thumbnailUrl} />
                  ) : (
                    <span className={classes.text}>{title}</span>
                  )}
                  <span className={classes.score}>
                    {formatCount(score, 'point')}
                  </span>
                  {images.length > 1 && (
                    <span className={classes.count}>
                      {images.length} pictures
                    </span>
                  )}
                </span>
                {images.length > 0 && (
                  <span className={classes.title}>{title}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
