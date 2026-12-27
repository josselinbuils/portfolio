import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { REAL_SCALE, usePDFApp, usePDFState } from '../../../store/PDFApp';
import { fitWidth } from '../../../store/viewActions';
import classes from './ZoomField.module.css';

const FIT_PAGE = 'page';
const FIT_WIDTH = 'width';
const LEVELS = [50, 75, 100, 125, 150, 200, 300, 400].map((level) => ({
  label: `${level}%`,
  value: `${level}%`,
}));

export const ZoomField: FunctionComponent = () => {
  const app = usePDFApp();
  const scale = usePDFState((state) => state.scale);

  return (
    <Select
      acceptsOthers
      className={classes.zoomField}
      label="Zoom"
      onChange={(value) => {
        if (value === FIT_WIDTH) {
          fitWidth(app);
        } else if (value === FIT_PAGE) {
          app.viewer.current?.fitPage();
        } else {
          app.viewer.current?.setScale(
            (Number.parseInt(value, 10) / 100) * REAL_SCALE,
          );
        }
        app.viewer.current?.focus();
      }}
      options={[
        { label: 'Fit width', value: FIT_WIDTH },
        { label: 'Whole page', value: FIT_PAGE },
        ...LEVELS,
      ]}
      value={`${Math.round((scale / REAL_SCALE) * 100)}%`}
    />
  );
};
