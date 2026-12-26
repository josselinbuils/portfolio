import cn from 'classnames';
import { useEffect, useState } from 'preact/hooks';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useStoredState } from '@/platform/hooks/useStoredState';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import { getAppPath } from '@/platform/utils/getAppPath';
import { getPathTarget } from '@/platform/utils/getPathTarget';

import { Contents } from './components/Contents/Contents';
import { Post } from './components/Post/Post';
import { PostList } from './components/PostList/PostList';
import { Search } from './components/Search';
import { findList } from './helpers/findList';
import { getCode } from './helpers/getCode';
import { type MinitelPost } from './interfaces/MinitelPost';
import classes from './Minitel.module.css';
import { MinitelDescriptor } from './MinitelDescriptor';
import { type SiteId, SITES } from './sites';

type Reading = { index: number; posts: MinitelPost[]; site: SiteId };

const Minitel: WindowComponent = ({
  active,
  path,
  windowRef,
  ...injectedWindowProps
}) => {
  const { id } = injectedWindowProps;
  const [isPostOpen, setIsPostOpen] = useState(false);
  /** The contents are shown without any. */
  const [list, setList] = useState(() =>
    findList(getPathTarget(path) || 'minitel'),
  );
  /** Last post opened, among the ones it was in. */
  const [reading, setReading] = useState<Reading>();
  const [storedScreen, setScreen] = useStoredState('minitel-screen');
  const screen = storedScreen ?? 'grey';

  const { index = 0, posts = [] } = reading ?? {};
  const lastPost = posts.at(index);
  const listKey = list && Object.values(list).join('/');
  const listProps = {
    lastPost,
    onDial: (code: string) => setList(findList(code)),
    onOpenList: setList,
    onOpenPost: (newPosts: MinitelPost[], newIndex: number, site: SiteId) => {
      setReading({ index: newIndex, posts: newPosts, site });
      setIsPostOpen(true);
    },
  };

  useEffect(() => {
    windowManager.setPath(
      id,
      getAppPath(MinitelDescriptor, list && getCode(list)),
    );
  }, [id, list]);

  useKeyMap(
    {
      ArrowLeft: () => turn(-1),
      ArrowRight: () => turn(1),
    },
    active && isPostOpen,
  );
  useKeyMap(
    { Escape: () => (isPostOpen ? setIsPostOpen(false) : closeList()) },
    active && (isPostOpen || list !== undefined),
  );

  function closeList() {
    setList(undefined);
  }

  function turn(step: -1 | 1) {
    if (reading && posts[index + step]) {
      setReading({ ...reading, index: index + step });
    }
  }

  return (
    <Window
      active={active}
      className={classes.window}
      minHeight={680}
      minWidth={720}
      ref={windowRef}
      title="Minitel"
      titleBarContent={
        <div aria-label="Screen" className={classes.switch} role="group">
          {(['grey', 'color'] as const).map((name) => (
            <button
              aria-pressed={name === screen}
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
                <Contents
                  {...listProps}
                  isBehind={isPostOpen || list !== undefined}
                />
                {list &&
                  ('site' in list ? (
                    <PostList
                      {...listProps}
                      isBehind={isPostOpen}
                      key={listKey}
                      list={list}
                      onClose={closeList}
                      onMissing={() => setList({ words: list.section })}
                    />
                  ) : (
                    <Search
                      {...listProps}
                      isBehind={isPostOpen}
                      key={listKey}
                      onClose={closeList}
                      words={list.words}
                    />
                  ))}
                {isPostOpen && reading && lastPost && (
                  <Post
                    key={lastPost.id}
                    onClose={() => setIsPostOpen(false)}
                    onNext={posts[index + 1] && (() => turn(1))}
                    onPrevious={posts[index - 1] && (() => turn(-1))}
                    position={`${index + 1}/${posts.length}`}
                    post={lastPost}
                    siteName={SITES[reading.site].name}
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

export default Minitel;
