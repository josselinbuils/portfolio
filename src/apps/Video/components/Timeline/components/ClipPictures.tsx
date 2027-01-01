import { type FunctionComponent } from 'preact';

import { useMedia } from '../../../store/VideoApp';
import { type Clip } from '../../../types/Film';
import { type Media } from '../../../types/Media';
import classes from './ClipPictures.module.css';
import { Thumbnail } from './Thumbnail';

export type ClipPicturesProps = {
  clip: Clip;
  height: number;
  pixelsPerSecond: number;
};

/** The pictures of a clip, side by side. They stay in place when it is trimmed. */
export const ClipPictures: FunctionComponent<ClipPicturesProps> = ({
  clip,
  height,
  pixelsPerSecond,
}) => {
  const media = useMedia(clip.mediaId);

  return (
    <span className={classes.pictures}>
      {media &&
        getPictures(clip, media, height, pixelsPerSecond).map(
          ({ index, left, time, width }) => (
            <span key={index} style={{ left }}>
              <Thumbnail
                height={height}
                media={media}
                time={time}
                width={width}
              />
            </span>
          ),
        )}
    </span>
  );
};

function getPictures(
  { end, speed, start }: Clip,
  media: Media,
  height: number,
  pixelsPerSecond: number,
) {
  const width = (height * media.width) / media.height;
  const step = (width / pixelsPerSecond) * speed;
  const first = Math.floor(start / step);

  return Array.from(
    { length: Math.max(Math.ceil(end / step) - first, 1) },
    (_, offset) => {
      const index = first + offset;

      return {
        index,
        left: ((index * step - start) / speed) * pixelsPerSecond,
        time: Math.min((index + 0.5) * step, media.duration),
        width: width + 1,
      };
    },
  );
}
