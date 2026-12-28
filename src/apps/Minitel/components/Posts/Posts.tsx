import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

import { useMinitel } from '../../hooks/useMinitel';
import { type MinitelPost } from '../../interfaces/MinitelPost';
import { type PostListId, type SiteId, SITES } from '../../sites';
import { LineCut } from '../LineCut/LineCut';
import { Line } from './components/Line';
import { Tile } from './components/Tile';
import classes from './Posts.module.css';

const PREVIEW_COUNTS: Record<SiteId, number> = { hackernews: 7, reddit: 4 };
/** Only the wide screens show more tiles than the count of their site. */
const PREVIEW_MAX = 7;

export type OpenPost = (
  posts: MinitelPost[],
  index: number,
  site: SiteId,
) => void;

type PostsProps = {
  isBehind: boolean;
  /** Only shows the first ones. A button shows the other ones of a search. */
  isPreview?: boolean;
  /** Last post opened. */
  lastPost?: MinitelPost;
  list: PostListId;
  onMissing?: () => void;
  onOpenPost: OpenPost;
};

/** Tiles for a site of pictures, lines for a site of articles. */
export const Posts: FunctionComponent<PostsProps> = ({
  isBehind,
  isPreview = false,
  lastPost,
  list: { filter, section, site, words },
  onMissing,
  onOpenPost,
}) => {
  const [attempt, setAttempt] = useState(0);
  const [isWhole, setIsWhole] = useState(!isPreview);
  const lastRef = useRef<HTMLButtonElement>(null);
  const path = [site, section.toLowerCase(), filter].filter(Boolean).join('/');
  const { data: posts, error } = useMinitel<MinitelPost[]>(
    words ? `${path}?words=${encodeURIComponent(words)}` : path,
    attempt,
  );
  const hasPictures = site === 'reddit';
  /** The posts found are always shown with their title. */
  const isBrief = isPreview && !words;

  useEffect(() => {
    if (!isBehind) {
      lastRef.current?.focus();
    }
  }, [isBehind]);

  // Before the error is seen
  useLayoutEffect(() => {
    if (error === 'missing') {
      onMissing?.();
    }
  }, [error, onMissing]);

  if (error) {
    const name = hasPictures && !words ? section : SITES[site].name;

    return (
      <LineCut
        onRetry={() => setAttempt(attempt + 1)}
        reason={`${name} does not answer.`}
      />
    );
  }
  if (!posts) {
    return <p className={classes.dialling}>Dialling</p>;
  }
  if (posts.length === 0) {
    return <p>No posts found.</p>;
  }
  const items = posts.map((post, index) => ({ index, post }));
  const shownItems = isWhole
    ? items
    : items
        .filter(
          ({ post }) => !isBrief || !hasPictures || post.images.length > 0,
        )
        .slice(0, PREVIEW_MAX);

  return (
    <>
      <ul
        className={cn(hasPictures ? classes.tiles : classes.lines, {
          [classes.preview]: isPreview,
          [classes.row]: !isWhole,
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
                <Tile isPreview={isBrief} post={post} />
              ) : (
                <Line isPreview={isBrief} post={post} />
              )}
            </button>
          </li>
        ))}
      </ul>
      {words && !isWhole && posts.length > PREVIEW_COUNTS[site] && (
        <button
          className={classes.all}
          onClick={({ currentTarget }) => {
            // The button goes away: the focus stays next to the new posts
            Array.from(
              currentTarget.previousElementSibling?.querySelectorAll(
                'button',
              ) ?? [],
            )
              .findLast((button) => button.checkVisibility())
              ?.focus();
            setIsWhole(true);
          }}
          type="button"
        >
          All {posts.length} posts
        </button>
      )}
    </>
  );
};
