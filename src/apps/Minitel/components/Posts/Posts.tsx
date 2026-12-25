import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { useMinitel } from '../../hooks/useMinitel';
import { type MinitelPost } from '../../interfaces/MinitelPost';
import { type PostListId, type SiteId, SITES } from '../../sites';
import { LineCut } from '../LineCut/LineCut';
import { Line } from './components/Line';
import { Tile } from './components/Tile';
import classes from './Posts.module.css';

const PREVIEW_COUNTS: Record<SiteId, number> = { hackernews: 7, reddit: 4 };

export type OpenPost = (
  posts: MinitelPost[],
  index: number,
  site: SiteId,
) => void;

type PostsProps = {
  isBehind: boolean;
  /** Only shows the first ones. */
  isPreview?: boolean;
  /** Last post opened. */
  lastPost?: MinitelPost;
  list: PostListId;
  onOpenPost: OpenPost;
};

/** Tiles for a site of pictures, lines for a site of articles. */
export const Posts: FunctionComponent<PostsProps> = ({
  isBehind,
  isPreview = false,
  lastPost,
  list: { filter, section, site },
  onOpenPost,
}) => {
  const [attempt, setAttempt] = useState(0);
  const lastRef = useRef<HTMLButtonElement>(null);
  const { data: posts, error } = useMinitel<MinitelPost[]>(
    [site, section.toLowerCase(), filter].filter(Boolean).join('/'),
    attempt,
  );
  const hasPictures = site === 'reddit';

  useEffect(() => {
    if (!isBehind) {
      lastRef.current?.focus();
    }
  }, [isBehind]);

  if (error) {
    const name = hasPictures ? section : SITES[site].name;

    return (
      <LineCut
        onRetry={() => setAttempt(attempt + 1)}
        reason={
          error === 'missing'
            ? `${name} does not exist, or is private.`
            : `${name} does not answer.`
        }
      />
    );
  }
  if (!posts) {
    return <p className={classes.dialling}>Dialling</p>;
  }
  const items = posts.map((post, index) => ({ index, post }));
  const shownItems = isPreview
    ? items
        .filter(({ post }) => !hasPictures || post.images.length > 0)
        .slice(0, PREVIEW_COUNTS[site])
    : items;

  return (
    <ul
      className={cn(hasPictures ? classes.tiles : classes.lines, {
        [classes.preview]: isPreview,
      })}
    >
      {shownItems.map(({ index, post }) => (
        <li key={post.id}>
          <button
            onClick={() => onOpenPost(posts, index, site)}
            ref={post === lastPost ? lastRef : undefined}
            type="button"
          >
            {hasPictures ? (
              <Tile isPreview={isPreview} post={post} />
            ) : (
              <Line isPreview={isPreview} post={post} />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
};
