import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { formatCount } from '../../../helpers/formatCount';
import { type MinitelPost } from '../../../interfaces/MinitelPost';
import classes from '../Posts.module.css';

type TileProps = { isPreview: boolean; post: MinitelPost };

export const Tile: FunctionComponent<TileProps> = ({
  isPreview,
  post: { images, score = 0, title, video },
}) => {
  const [failedCount, setFailedCount] = useState(0);
  /** Reddit no longer has all the pictures of its posts. */
  const image = images.at(failedCount);
  const imageCount = images.length - failedCount;

  return (
    <>
      <span className={classes.picture}>
        {image ? (
          <img
            alt={isPreview ? title : ''}
            loading="lazy"
            onError={() => setFailedCount(failedCount + 1)}
            src={image.thumbnailUrl}
          />
        ) : (
          <span className={classes.text}>{title}</span>
        )}
        {!isPreview && (
          <span className={classes.score}>{formatCount(score, 'point')}</span>
        )}
        {!isPreview && imageCount > 1 && (
          <span className={classes.count}>{imageCount} pictures</span>
        )}
        {video && (
          <span className={classes.count}>
            {video.length ? `Video ${video.length}` : 'GIF'}
          </span>
        )}
      </span>
      {!isPreview && image && <span className={classes.title}>{title}</span>}
    </>
  );
};
