import { type FunctionComponent } from 'preact';
import { type MutableRefObject } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';

import { attempt } from '../../../../../store/messages';
import { usePDFApp } from '../../../../../store/PDFApp';
import { type Box } from '../../../../../types/Geometry';
import { type PageInfo } from '../../../../../types/Page';
import { keepLatest } from '../../../../../utils/keepLatest';
import { getPixelScale } from '../helpers/getPixelScale';
import classes from '../Page.module.css';

export type PageCanvasProps = {
  /** What is on screen, drawn apart when the picture of the page is not sharp enough. */
  detail: Box | undefined;
  /** With the version of the page that is now on screen. */
  onDraw: (version: number) => void;
  page: PageInfo;
  scale: number;
};

/** Of the zoom, during which the previous picture is stretched. */
const QUIET_MS = 120;

export const PageCanvas: FunctionComponent<PageCanvasProps> = ({
  detail,
  onDraw,
  page,
  scale,
}) => {
  const app = usePDFApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const detailCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef =
    useRef<
      (page: PageInfo, scale: number, detail: Box | undefined) => Promise<void>
    >(undefined);
  const lastRef = useRef<{ page: PageInfo; scale: number }>(undefined);
  const [detailBox, setDetailBox] = useState<Box>();

  useEffect(() => {
    const controller = new AbortController();
    const engine = app.withSignal(controller.signal);

    async function drawPart(
      ref: MutableRefObject<HTMLCanvasElement | null>,
      ...args: Parameters<typeof engine.drawPage>
    ): Promise<void> {
      const { height, pixels, width } = await engine.drawPage(...args);
      const canvas = ref.current;

      if (canvas) {
        canvas.height = height;
        canvas.width = width;
        canvas.getContext('bitmaprenderer')?.transferFromImageBitmap(pixels);
      }
    }

    drawRef.current = keepLatest(async (newPage, newScale, area) => {
      await attempt(app, async () => {
        const { id, version } = newPage;
        const { isLimited, pixelScale } = getPixelScale(newPage, newScale);
        const hasDetail = isLimited && area !== undefined;

        // What is on screen comes first
        if (hasDetail) {
          await drawPart(
            detailCanvasRef,
            id,
            newScale * devicePixelRatio,
            area,
          );
          setDetailBox(area);
          onDraw(version);
        }
        await drawPart(canvasRef, id, pixelScale);

        if (!hasDetail) {
          setDetailBox(undefined);
          onDraw(version);
        }
      });
    });

    return () => controller.abort();
  }, [app, onDraw]);

  useEffect(() => {
    const last = lastRef.current;
    const isZooming = last?.page === page && last.scale !== scale;
    const draw = () => {
      lastRef.current = { page, scale };
      void drawRef.current?.(page, scale, detail);
    };

    if (isZooming) {
      const timeout = setTimeout(draw, QUIET_MS);
      return () => clearTimeout(timeout);
    }
    draw();
  }, [detail, page, scale]);

  return (
    <>
      <canvas aria-hidden className={classes.canvas} ref={canvasRef} />
      <canvas
        aria-hidden
        className={classes.detail}
        ref={detailCanvasRef}
        style={
          detailBox
            ? {
                height: `calc(${detailBox.height}px * var(--scale))`,
                left: `calc(${detailBox.x}px * var(--scale))`,
                top: `calc(${detailBox.y}px * var(--scale))`,
                width: `calc(${detailBox.width}px * var(--scale))`,
              }
            : { display: 'none' }
        }
      />
    </>
  );
};
