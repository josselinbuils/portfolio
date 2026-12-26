import { type FunctionComponent } from 'preact';

import { formatCount } from '../../../helpers/formatCount';
import { type MinitelPost } from '../../../interfaces/MinitelPost';
import classes from '../Posts.module.css';

type TileProps = { isPreview: boolean; post: MinitelPost };

export const Tile: FunctionComponent<TileProps> = ({
  isPreview,
  post: { images, score = 0, title, video },
}) => {
  const videoMark = video && (
    <span className={classes.count}>
      {video.length ? `Video ${video.length}` : 'GIF'}
    </span>
  );

  if (isPreview) {
    return (
      <span className={classes.picture}>
        <img alt={title} src={images[0].thumbnailUrl} />
        {videoMark}
      </span>
    );
  }
  return (
    <>
      <span className={classes.picture}>
        {images.length > 0 ? (
          <img alt="" loading="lazy" src={images[0].thumbnailUrl} />
        ) : (
          <span className={classes.text}>{title}</span>
        )}
        <span className={classes.score}>{formatCount(score, 'point')}</span>
        {images.length > 1 && (
          <span className={classes.count}>{images.length} pictures</span>
        )}
        {videoMark}
      </span>
      {images.length > 0 && <span className={classes.title}>{title}</span>}
    </>
  );
};
