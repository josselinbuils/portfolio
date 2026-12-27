import { faMagnifyingGlassMinus } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlassMinus';
import { faMagnifyingGlassPlus } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlassPlus';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { type FunctionComponent } from 'preact';

import { ZOOM_LEVELS } from '../../../constants';
import classes from '../Toolbar.module.css';

export type ZoomButtonsProps = {
  /** Whether the reset fits the image to the screen. */
  isFitting?: boolean;
  onResetZoom: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  zoom: number;
};

export const ZoomButtons: FunctionComponent<ZoomButtonsProps> = ({
  isFitting = false,
  onResetZoom,
  onZoomIn,
  onZoomOut,
  zoom,
}) => {
  const percentage = `${Math.round(zoom * 100)}%`;

  return (
    <>
      <button
        aria-label="Zoom out"
        className={classes.actionBtn}
        disabled={zoom <= ZOOM_LEVELS[0]}
        onClick={onZoomOut}
        title="Zoom out"
        type="button"
      >
        <FontAwesomeIcon icon={faMagnifyingGlassMinus} />
      </button>
      <button
        aria-label={`Zoom: ${percentage} — click to ${isFitting ? 'fit' : 'reset'}`}
        className={classes.zoomLabel}
        onClick={onResetZoom}
        title={isFitting ? 'Fit to the screen' : 'Reset zoom'}
        type="button"
      >
        {isFitting && 'Fit · '}
        {percentage}
      </button>
      <button
        aria-label="Zoom in"
        className={classes.actionBtn}
        disabled={zoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
        onClick={onZoomIn}
        title="Zoom in"
        type="button"
      >
        <FontAwesomeIcon icon={faMagnifyingGlassPlus} />
      </button>
    </>
  );
};
