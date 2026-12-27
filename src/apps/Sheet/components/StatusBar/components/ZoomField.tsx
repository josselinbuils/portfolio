import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { useSheetStore } from '../../../store/useSheetStore';
import { getZoom, setZoom, ZOOM_LEVELS } from '../../../store/zoomActions';
import classes from '../StatusBar.module.css';

export type ZoomFieldProps = {
  onDone: () => void;
};

const OPTIONS = ZOOM_LEVELS.map(formatZoom).map((text) => ({
  label: text,
  value: text,
}));

export const ZoomField: FunctionComponent<ZoomFieldProps> = ({ onDone }) => {
  const zoom = useSheetStore(getZoom);

  return (
    <Select
      acceptsOthers
      className={classes.zoom}
      label="Zoom"
      onChange={(value) => {
        setZoom(Number.parseInt(value, 10) / 100);
        onDone();
      }}
      options={OPTIONS}
      value={formatZoom(zoom)}
    />
  );
};

function formatZoom(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}
