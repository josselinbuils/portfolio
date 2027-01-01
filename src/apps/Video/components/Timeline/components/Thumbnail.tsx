import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { noop } from '@/platform/utils/noop';

import { useVideoApp } from '../../../store/VideoApp';
import { type Media } from '../../../types/Media';

export type ThumbnailProps = {
  height: number;
  media: Media;
  time: number;
  width: number;
};

/** A picture of a video, read once it is on screen. */
export const Thumbnail: FunctionComponent<ThumbnailProps> = ({
  height,
  media,
  time,
  width,
}) => {
  const { thumbnails } = useVideoApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const context = canvas.getContext('2d')!;
    let stop: () => void = noop;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(({ isIntersecting }) => isIntersecting)) {
        observer.disconnect();
        stop = thumbnails.watch(media, time, (image) =>
          context.drawImage(image, 0, 0, canvas.width, canvas.height),
        );
      }
    });
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      stop();
    };
  }, [media, thumbnails, time]);

  return (
    <canvas
      height={height * devicePixelRatio}
      ref={canvasRef}
      style={{ height, width }}
      width={Math.round(width * devicePixelRatio)}
    />
  );
};
