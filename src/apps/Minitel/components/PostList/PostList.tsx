import { type FunctionComponent } from 'preact';

import { getCode } from '../../helpers/getCode';
import { type MinitelPost } from '../../interfaces/MinitelPost';
import { createListId, type PostListId, SITES } from '../../sites';
import { CodeBar } from '../CodeBar/CodeBar';
import { Page } from '../Page/Page';
import { type OpenPost, Posts } from '../Posts/Posts';
import classes from './PostList.module.css';

const FILTERS = { hot: 'Hot', top: 'Top of all time' };

type PostListProps = {
  isBehind: boolean;
  lastPost?: MinitelPost;
  list: PostListId;
  onClose: () => void;
  onDial: (code: string) => void;
  /** The list does not exist, or is private. */
  onMissing: () => void;
  onOpenList: (list: PostListId) => void;
  onOpenPost: OpenPost;
};

/** All the posts of a section of a site. */
export const PostList: FunctionComponent<PostListProps> = ({
  isBehind,
  lastPost,
  list,
  onClose,
  onDial,
  onMissing,
  onOpenList,
  onOpenPost,
}) => {
  const { filter, section, site } = list;

  return (
    <Page isBehind={isBehind}>
      <CodeBar code={getCode(list)} onDial={onDial}>
        <button onClick={onClose} type="button">
          Back
        </button>
      </CodeBar>
      <div className={classes.menu}>
        <nav aria-label={SITES[site].name}>
          {SITES[site].sections.map((name) => (
            <button
              aria-pressed={name.toLowerCase() === section.toLowerCase()}
              key={name}
              onClick={() => onOpenList(createListId(site, name))}
              type="button"
            >
              {name}
            </button>
          ))}
        </nav>
        {filter && (
          <nav aria-label="Order" className={classes.filters}>
            {(['hot', 'top'] as const).map((name) => (
              <button
                aria-pressed={name === filter}
                key={name}
                onClick={() => onOpenList({ ...list, filter: name })}
                type="button"
              >
                {FILTERS[name]}
              </button>
            ))}
          </nav>
        )}
      </div>
      <div className={classes.posts}>
        <Posts
          isBehind={isBehind}
          lastPost={lastPost}
          list={list}
          onMissing={onMissing}
          onOpenPost={onOpenPost}
        />
      </div>
    </Page>
  );
};
