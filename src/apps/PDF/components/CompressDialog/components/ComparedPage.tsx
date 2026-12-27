import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { type AsyncEngineMethods } from '../../../engine/core/createEngineClient';
import { REAL_SCALE, usePDFApp, usePDFState } from '../../../store/PDFApp';
import { type CompressedFile } from '../../../types/Document';
import { showPicture } from '../../../utils/showPicture';
import { NumberField } from '../../Properties/components/NumberField';
import { getPixelScale } from '../../Viewer/components/Page/helpers/getPixelScale';
import dialogClasses from '../CompressDialog.module.css';
import classes from './ComparedPage.module.css';

export type ComparedPageProps = {
  engine: AsyncEngineMethods;
  /** The page is drawn again when it changes. */
  result?: CompressedFile;
};

/** A page at its real size, before and after. */
export const ComparedPage: FunctionComponent<ComparedPageProps> = ({
  engine,
  result,
}) => {
  const app = usePDFApp();
  const currentIndex = usePDFState((state) => state.currentIndex);
  const pages = usePDFState((state) => state.pages);
  const [chosenIndex, setChosenIndex] = useState<number>();
  const [isOriginal, setIsOriginal] = useState(false);
  /** The same one with all the settings, to compare them. */
  const [place, setPlace] = useState<CompressedFile['place']>();
  const compressedCanvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement>(null);
  const index = chosenIndex ?? place?.pageId ?? currentIndex;
  const page = pages[index];
  const { pixelScale } = getPixelScale(page, REAL_SCALE);

  if (!place && result?.place) {
    setPlace(result.place);
  }

  useEffect(() => {
    void engine
      .drawPage(index, pixelScale)
      .then((picture) => showPicture(originalCanvasRef.current, picture))
      .catch(() => {});
  }, [engine, index, pixelScale]);

  useEffect(() => {
    if (result) {
      void engine
        .drawCompressedPage(index, pixelScale)
        .then((picture) => showPicture(compressedCanvasRef.current, picture))
        .catch(() => {});
    }
  }, [engine, index, pixelScale, result]);

  useEffect(() => {
    const frame = frameRef.current;

    if (frame && place) {
      const { height, width, x, y } = place.box;

      frame.scrollTo(
        (x + width / 2) * REAL_SCALE - frame.clientWidth / 2,
        (y + height / 2) * REAL_SCALE - frame.clientHeight / 2,
      );
    }
  }, [place]);

  return (
    <div className={classes.comparedPage}>
      <div aria-label="Preview" className={dialogClasses.row} role="group">
        {[true, false].map((value) => (
          <label key={String(value)}>
            <input
              checked={isOriginal === value}
              name={`${app.htmlId}-compared`}
              onChange={() => setIsOriginal(value)}
              type="radio"
            />
            {value ? 'Original' : 'Compressed'}
          </label>
        ))}
        {pages.length > 1 && (
          <div className={classes.page}>
            <NumberField
              className={classes.number}
              label="Page"
              max={pages.length}
              min={1}
              onChange={(value) => setChosenIndex(Math.round(value) - 1)}
              value={index + 1}
            />
            of {pages.length}
          </div>
        )}
      </div>
      <div
        aria-label={`Page ${index + 1} at 100%`}
        className={classes.frame}
        ref={frameRef}
        role="region"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- moved with the arrows
        tabIndex={0}
      >
        <div
          className={classes.sheet}
          style={{
            height: page.height * REAL_SCALE,
            width: page.width * REAL_SCALE,
          }}
        >
          <canvas ref={originalCanvasRef} />
          <canvas hidden={isOriginal} ref={compressedCanvasRef} />
        </div>
      </div>
    </div>
  );
};
