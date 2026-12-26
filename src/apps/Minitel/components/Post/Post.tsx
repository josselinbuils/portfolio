import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { formatCount } from '../../helpers/formatCount';
import { useMinitel } from '../../hooks/useMinitel';
import { type MinitelComment } from '../../interfaces/MinitelComment';
import { type MinitelPost } from '../../interfaces/MinitelPost';
import { RichText } from './components/RichText';
import { Video } from './components/Video';
import classes from './Post.module.css';

type PostProps = {
  onClose: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  position: string;
  post: MinitelPost;
  siteName: string;
};

export const Post: FunctionComponent<PostProps> = ({
  onClose,
  onNext,
  onPrevious,
  position,
  post,
  siteName,
}) => {
  const { author, images, link, numComments, score, since, video } = post;
  const contentRef = useRef<HTMLDivElement>(null);
  const { data: comments, error } = useMinitel<MinitelComment[]>(
    numComments > 0 ? post.commentsPath : undefined,
  );

  // The arrows of the keyboard scroll the post
  useEffect(() => contentRef.current?.focus(), []);

  return (
    <article className={classes.post}>
      <div className={classes.content} ref={contentRef} tabIndex={-1}>
        <header>
          <span>{post.place}</span>
          <span>{position}</span>
        </header>
        <h1>{post.title}</h1>
        {video ? (
          <Video image={images.at(0)} video={video} />
        ) : (
          images.map(({ height, photoUrl, width }) => (
            <img
              alt=""
              height={height}
              key={photoUrl}
              loading="lazy"
              src={photoUrl}
              width={width}
            />
          ))
        )}
        <p className={classes.facts}>
          {[score !== undefined && formatCount(score, 'point'), since, author]
            .filter(Boolean)
            .join(', ')}
        </p>
        {link && (
          <a
            className={classes.link}
            href={link.url}
            rel="noreferrer"
            target="_blank"
          >
            Read {link.site}
          </a>
        )}
        {post.text.length > 0 && <RichText text={post.text} />}
        <h2>{formatCount(numComments, 'comment')}</h2>
        {error && <p>The comments do not answer.</p>}
        {comments?.map((comment) => (
          <section
            key={comment.id}
            style={{ marginLeft: `${comment.depth * 1.5}em` }}
          >
            <p className={classes.facts}>
              {[
                comment.author,
                comment.score !== undefined &&
                  formatCount(comment.score, 'point'),
                comment.since,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
            <RichText text={comment.text} />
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
        <a href={post.url} rel="noreferrer" target="_blank">
          Open on {siteName}
        </a>
      </footer>
    </article>
  );
};
