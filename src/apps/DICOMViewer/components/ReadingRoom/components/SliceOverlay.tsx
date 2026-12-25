import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type Viewport } from '../../../models/Viewport';
import { getSlices, moveToSlice } from '../../../utils/slices';
import { getOrientationLetters } from '../helpers/getOrientationLetters';
import { getScale } from '../helpers/getScale';
import classes from '../ReadingRoom.module.css';

export type SliceOverlayProps = {
  hasLetters: boolean;
  viewport: Viewport;
};

export const SliceOverlay: FunctionComponent<SliceOverlayProps> = ({
  hasLetters,
  viewport,
}) => {
  const { dicom } = viewport.dataset.frames[0];
  const { count, index } = getSlices(viewport);
  const letters: Record<string, string> =
    dicom.imageOrientation && hasLetters
      ? getOrientationLetters(viewport.camera)
      : {};
  const scale =
    dicom.pixelSpacing && viewport.height > 0
      ? getScale(viewport.camera.fieldOfView / viewport.height)
      : undefined;

  return (
    <>
      {Object.entries(letters).map(([side, letter]) => (
        <span className={cn(classes.letter, classes[side])} key={side}>
          {letter}
        </span>
      ))}
      {scale && (
        <span
          className={classes.scale}
          style={{ '--length': `${scale.lengthPx}px` }}
        >
          {scale.label}
        </span>
      )}
      {count > 1 && (
        <label
          className={classes.ruler}
          style={{ '--position': index / (count - 1) }}
        >
          <input
            aria-label="Slice"
            max={count - 1}
            min={0}
            onInput={(event) =>
              moveToSlice(viewport, event.currentTarget.valueAsNumber)
            }
            type="range"
            value={index}
          />
          <span className={classes.sliceNumber}>{index + 1}</span>
        </label>
      )}
    </>
  );
};
