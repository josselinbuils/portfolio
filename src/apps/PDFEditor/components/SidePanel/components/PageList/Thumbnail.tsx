import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { attempt } from '../../../../store/messages';
import { usePDFApp } from '../../../../store/PDFApp';
import { type PageInfo } from '../../../../types/Page';

export type ThumbnailProps = {
  page: PageInfo;
  /** In pixels. */
  width: number;
};

/** Not to draw the ones that are only passing by, nor at each key that is typed. */
const QUIET_MS = 150;

export const Thumbnail: FunctionComponent<ThumbnailProps> = ({
  page,
  width,
}) => {
  const app = usePDFApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { id, version } = page;

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(
      () =>
        void attempt(app, async () => {
          const picture = await app
            .withSignal(controller.signal)
            .drawThumbnail(id, width * devicePixelRatio);
          const canvas = canvasRef.current;

          if (canvas) {
            canvas.height = picture.height;
            canvas.width = picture.width;
            canvas
              .getContext('bitmaprenderer')
              ?.transferFromImageBitmap(picture.pixels);
          }
        }),
      QUIET_MS,
    );

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [app, id, version, width]);

  return <canvas aria-hidden ref={canvasRef} />;
};
