import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { noop } from '@/platform/utils/noop';

import {
  type PostImage,
  type PostVideo,
} from '../../../interfaces/MinitelPost';
import classes from '../Post.module.css';

type VideoProps = { image?: PostImage; video: PostVideo };

/** Loads nothing before it is started, except a GIF, which plays by itself. */
export const Video: FunctionComponent<VideoProps> = ({
  image,
  video: { hlsUrl, length, mp4Url },
}) => {
  const isGif = length === undefined;
  const isAutomatic =
    isGif && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [isSilent, setIsSilent] = useState(false);
  const [status, setStatus] = useState<'broken' | 'ready' | 'started'>(
    isAutomatic ? 'started' : 'ready',
  );
  const videoRef = useRef<HTMLVideoElement>(null);

  // Ends its download once the post is left
  useEffect(() => {
    const video = videoRef.current;

    return () => {
      video?.replaceChildren();
      video?.load();
    };
  }, []);

  function start() {
    const video = videoRef.current as HTMLVideoElement;

    setIsSilent(false);
    setStatus('started');
    // Also asks again after a failure
    video.load();
    video.play().then(() => video.focus(), noop);
  }

  return (
    <>
      <div
        className={classes.video}
        style={{ '--ratio': image && image.width / image.height }}
      >
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- Reddit gives none */}
        <video
          autoPlay={isAutomatic}
          controls={status === 'started'}
          // Chrome needs it to read the HLS lists of another site
          crossOrigin={hlsUrl ? 'anonymous' : undefined}
          loop={isGif}
          muted={isGif}
          onError={() => setStatus('broken')}
          onKeyDown={(event) => {
            // They move the video instead of changing the post
            if (event.key.startsWith('Arrow')) {
              event.stopPropagation();
            }
          }}
          onTimeUpdate={({ currentTarget }) => {
            const isShown =
              document.pictureInPictureElement ??
              currentTarget.checkVisibility({ visibilityProperty: true });

            // Its window is minimised
            if (!isGif && !isShown) {
              currentTarget.pause();
            }
          }}
          playsInline
          poster={image?.photoUrl}
          preload="none"
          ref={videoRef}
        >
          {hlsUrl && (
            <source
              onError={() => setIsSilent(true)}
              src={hlsUrl}
              type="application/vnd.apple.mpegurl"
            />
          )}
          <source
            onError={() => setStatus('broken')}
            src={mp4Url}
            type="video/mp4"
          />
        </video>
        {status !== 'started' && (
          <button className={classes.start} onClick={start} type="button">
            <span>
              {status === 'broken'
                ? 'No answer. Try again'
                : `Play ${length ?? ''}`}
            </span>
          </button>
        )}
      </div>
      {status === 'started' && isSilent && (
        <p>This browser plays it without its sound.</p>
      )}
    </>
  );
};
