import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import classes from './ZoomField.module.css';

const FIT_WIDTH = 'width';
const LEVELS = [50, 75, 100, 125, 150, 200, 300, 400].map((level) => ({
  label: `${level}%`,
  value: `${level}%`,
}));
/** Pixels per point, when a page has its real size on screen. */
const REAL_SCALE = 96 / 72;

export const ZoomField: FunctionComponent = () => {
  const app = usePDFApp();
  const isFitWidth = usePDFState((state) => state.isFitWidth);
  const scale = usePDFState((state) => state.scale);

  return (
    <Select
      acceptsOthers
      className={classes.zoomField}
      label="Zoom"
      onChange={(value) => {
        if (value === FIT_WIDTH) {
          app.setState({ isFitWidth: true });
        } else {
          app.viewer.current?.setScale(
            (Number.parseInt(value, 10) / 100) * REAL_SCALE,
          );
        }
        app.viewer.current?.focus();
      }}
      options={[
        { label: `Fit width${isFitWidth ? ' ✓' : ''}`, value: FIT_WIDTH },
        ...LEVELS,
      ]}
      value={`${Math.round((scale / REAL_SCALE) * 100)}%`}
    />
  );
};
