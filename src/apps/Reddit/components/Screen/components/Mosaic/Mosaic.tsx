import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { type Palette } from '../../../../palettes';
import { encodeMosaic } from './helpers/encodeMosaic';
import { loadThumbnail } from './helpers/loadThumbnail';
import classes from './Mosaic.module.css';

/** Width of a cell of the screen divided by its height. */
const CELL_RATIO = 0.8;
/** Share of the height cut at the top, faces being rather there. */
const TOP_CROP = 0.42;

type MosaicProps = {
  alt: string;
  columns: number;
  palette: Palette;
  rows: number;
  url: string;
};

export const Mosaic: FunctionComponent<MosaicProps> = ({
  alt,
  columns,
  palette,
  rows,
  url,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let isOutdated = false;

    async function draw() {
      const image = await loadThumbnail(url);
      const context = canvasRef.current?.getContext('2d', {
        willReadFrequently: true,
      });

      if (isOutdated || !context) {
        return;
      }
      const { height, width } = context.canvas;
      const { naturalHeight, naturalWidth } = image;
      const ratio = (columns * CELL_RATIO) / rows;
      const croppedWidth = Math.min(naturalWidth, naturalHeight * ratio);
      const croppedHeight = croppedWidth / ratio;

      context.imageSmoothingQuality = 'high';
      context.drawImage(
        image,
        (naturalWidth - croppedWidth) / 2,
        (naturalHeight - croppedHeight) * TOP_CROP,
        croppedWidth,
        croppedHeight,
        0,
        0,
        width,
        height,
      );

      const pixels = context.getImageData(0, 0, width, height);

      encodeMosaic(pixels, palette);
      context.putImageData(pixels, 0, 0);
    }

    // The page is complete without its picture
    draw().catch(console.error);

    return () => {
      isOutdated = true;
    };
  }, [columns, palette, rows, url]);

  return (
    <canvas
      aria-label={alt}
      className={classes.mosaic}
      height={rows * 3}
      ref={canvasRef}
      role="img"
      width={columns * 2}
    />
  );
};
