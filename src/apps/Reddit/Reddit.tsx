import cn from 'classnames';
import { useState } from 'preact/hooks';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useStoredState } from '@/platform/hooks/useStoredState';

import { Post } from './components/Post/Post';
import { PostList } from './components/PostList/PostList';
import { useReddit } from './hooks/useReddit';
import { type RedditFilter } from './interfaces/RedditFilter';
import { type RedditPost } from './interfaces/RedditPost';
import classes from './Reddit.module.css';
import { subreddits } from './subreddits';

const Reddit: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<RedditFilter>('hot');
  const [isPostOpen, setIsPostOpen] = useState(false);
  const [postIndex, setPostIndex] = useState(0);
  const [screen, setScreen] = useStoredState('reddit-screen');
  const [subreddit, setSubreddit] = useState(subreddits[0]);

  const path = `r/${subreddit}/${filter}`;
  const { data: posts, error } = useReddit<RedditPost[]>(path, attempt);
  const post = isPostOpen ? posts?.[postIndex] : undefined;

  useKeyMap(
    {
      ArrowLeft: () => turn(-1),
      ArrowRight: () => turn(1),
      Escape: () => setIsPostOpen(false),
    },
    active && isPostOpen,
  );

  function turn(step: -1 | 1) {
    if (posts?.[postIndex + step]) {
      setPostIndex(postIndex + step);
    }
  }

  return (
    <Window
      active={active}
      className={classes.window}
      minHeight={680}
      minWidth={720}
      ref={windowRef}
      title="Reddit"
      titleBarContent={
        <div aria-label="Screen" className={classes.switch} role="group">
          {(['grey', 'color'] as const).map((name) => (
            <button
              aria-pressed={name === (screen ?? 'color')}
              key={name}
              onClick={() => setScreen(name)}
              // The page keeps the focus
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {name === 'grey' ? 'Grey' : 'Colour'}
            </button>
          ))}
        </div>
      }
      titleClassName={classes.titleBar}
      {...injectedWindowProps}
    >
      <div className={classes.terminal}>
        <div className={classes.front}>
          <div className={classes.bezel}>
            <div className={classes.tube}>
              <div
                className={cn(classes.screen, {
                  [classes.grey]: screen === 'grey',
                })}
              >
                <PostList
                  error={error}
                  filter={filter}
                  isBehind={post !== undefined}
                  key={path}
                  onOpenPost={(index) => {
                    setPostIndex(index);
                    setIsPostOpen(true);
                  }}
                  onOpenSubreddit={(newSubreddit, newFilter) => {
                    setSubreddit(newSubreddit);
                    setFilter(newFilter);
                    setPostIndex(0);
                  }}
                  onRetry={() => setAttempt(attempt + 1)}
                  postIndex={postIndex}
                  posts={posts}
                  subreddit={subreddit}
                />
                {posts && post && (
                  <Post
                    key={post.id}
                    onClose={() => setIsPostOpen(false)}
                    onNext={posts[postIndex + 1] && (() => turn(1))}
                    onPrevious={posts[postIndex - 1] && (() => turn(-1))}
                    position={`${postIndex + 1}/${posts.length}`}
                    post={post}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Window>
  );
};

export default Reddit;
