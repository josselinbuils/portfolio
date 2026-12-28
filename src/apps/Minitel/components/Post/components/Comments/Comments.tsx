import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { countComments } from '../../../../helpers/countComments';
import { formatCount } from '../../../../helpers/formatCount';
import { useMinitel } from '../../../../hooks/useMinitel';
import {
  type MinitelThread,
  type MoreComments,
} from '../../../../interfaces/MinitelComment';
import { MORE_COMMENTS_MAX } from '../../../../sites';
import classes from '../../Post.module.css';
import { RichText } from '../RichText';
import { addLeftComments } from './helpers/addLeftComments';

type CommentsProps = {
  comments: MinitelThread;
  /** The ones left out are loaded at once. */
  isAsked?: boolean;
  /** Where the server gives the ones of the post. */
  path: string;
  siteName: string;
};

type MoreProps = Omit<CommentsProps, 'comments'> & { more: MoreComments };

type RepliesProps = Omit<CommentsProps, 'isAsked'>;

export const Comments: FunctionComponent<CommentsProps> = ({
  comments,
  isAsked,
  ...props
}) => (
  <>
    {comments.map((comment) => {
      if ('count' in comment) {
        return (
          <More {...props} isAsked={isAsked} key={comment.id} more={comment} />
        );
      }
      const { author, id, replies, score, since, text } = comment;

      return (
        <section key={id}>
          <p className={classes.facts}>
            {[author, score !== undefined && formatCount(score, 'point'), since]
              .filter(Boolean)
              .join(', ')}
          </p>
          <RichText text={text} />
          {replies.length > 0 && <Replies {...props} comments={replies} />}
        </section>
      );
    })}
  </>
);

/** They fold. When they are all left out, they are loaded once unfolded. */
const Replies: FunctionComponent<RepliesProps> = (props) => {
  const { comments } = props;
  const count = countComments(comments);
  const isLeftOut = comments.every((comment) => 'count' in comment);
  const [isAsked, setIsAsked] = useState(false);
  const list = (
    <div className={classes.replies}>
      <Comments {...props} isAsked={isAsked} />
    </div>
  );

  // Only a link
  if (count === 0) {
    return list;
  }
  return (
    <details
      onToggle={isLeftOut ? () => setIsAsked(true) : undefined}
      open={!isLeftOut}
    >
      <summary>{formatCount(count, 'reply', 'replies')}</summary>
      {(isAsked || !isLeftOut) && list}
    </details>
  );
};

/** Loads the comments left out, or leads to them. */
const More: FunctionComponent<MoreProps> = ({
  isAsked = false,
  more,
  more: { count, ids, url },
  path,
  siteName,
}) => {
  const [attempt, setAttempt] = useState(isAsked ? 1 : 0);
  const loadedRef = useRef<HTMLDivElement>(null);
  const { data, error } = useMinitel<MinitelThread>(
    ids && attempt > 0
      ? `${path}/more?ids=${ids.slice(0, MORE_COMMENTS_MAX).join(',')}`
      : undefined,
    attempt,
  );
  const isDialling = attempt > 0 && !error;
  const name = count > 0 ? formatCount(count, 'more comment') : 'More comments';

  // The button had it
  useEffect(() => {
    if (data && document.activeElement === document.body) {
      loadedRef.current?.focus({ preventScroll: true });
    }
  }, [data]);

  if (data) {
    return (
      <div className={classes.loaded} ref={loadedRef} tabIndex={-1}>
        <Comments
          comments={addLeftComments(data, more)}
          path={path}
          siteName={siteName}
        />
      </div>
    );
  }
  if (url) {
    return (
      <p>
        <a href={url} rel="noreferrer" target="_blank">
          {name} on {siteName}
        </a>
      </p>
    );
  }
  return (
    <p>
      {error && `${siteName} does not answer. `}
      <button
        onClick={() => {
          if (!isDialling) {
            setAttempt(attempt + 1);
          }
        }}
        type="button"
      >
        {isDialling ? 'Dialling' : name}
      </button>
    </p>
  );
};
