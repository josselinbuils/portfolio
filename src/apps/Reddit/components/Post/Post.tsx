import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { formatCount } from '../../helpers/formatCount';
import { useReddit } from '../../hooks/useReddit';
import { type RedditComment } from '../../interfaces/RedditComment';
import { type RedditPost } from '../../interfaces/RedditPost';
import classes from './Post.module.css';

type PostProps = {
  onClose: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  position: string;
  post: RedditPost;
};

export const Post: FunctionComponent<PostProps> = ({
  onClose,
  onNext,
  onPrevious,
  position,
  post,
}) => {
  const { author, images, numComments, permalink, score, since } = post;
  const contentRef = useRef<HTMLDivElement>(null);
  const { data: comments, error } = useReddit<RedditComment[]>(
    `${post.subreddit}/comments/${post.id}`,
  );

  // The arrows of the keyboard scroll the post
  useEffect(() => contentRef.current?.focus(), []);

  return (
    <article className={classes.post}>
      <div className={classes.content} ref={contentRef} tabIndex={-1}>
        <header>
          <span>{post.subreddit}</span>
          <span>{position}</span>
        </header>
        <h1>{post.title}</h1>
        {images.map(({ height, photoUrl, width }) => (
          <img
            alt=""
            height={height}
            key={photoUrl}
            loading="lazy"
            src={photoUrl}
            width={width}
          />
        ))}
        <p className={classes.facts}>
          {formatCount(score, 'point')}, {since}, {author}
        </p>
        {post.text && <p>{post.text}</p>}
        <h2>{formatCount(numComments, 'comment')}</h2>
        {error && <p>The comments do not answer.</p>}
        {comments?.map((comment) => (
          <section
            key={comment.id}
            style={{ marginLeft: `${comment.depth * 1.5}em` }}
          >
            <p className={classes.facts}>
              {comment.author}, {formatCount(comment.score, 'point')},{' '}
              {comment.since}
            </p>
            <p>{comment.text}</p>
          </section>
        ))}
      </div>
      <footer>
        <button onClick={onClose} type="button">
          Back
        </button>
        <button disabled={!onPrevious} onClick={onPrevious} type="button">
          Previous
        </button>
        <button disabled={!onNext} onClick={onNext} type="button">
          Next
        </button>
        <a
          href={`https://www.reddit.com${permalink}`}
          rel="noreferrer"
          target="_blank"
        >
          Open on Reddit
        </a>
      </footer>
    </article>
  );
};
