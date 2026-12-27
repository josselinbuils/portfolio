import { type FunctionComponent } from 'preact';

import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import classes from './ZoomField.module.css';

const FIT_WIDTH = 'width';
const LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
/** Pixels per point, when a page has its real size on screen. */
const REAL_SCALE = 96 / 72;

export const ZoomField: FunctionComponent = () => {
  const app = usePDFApp();
  const isFitWidth = usePDFState((state) => state.isFitWidth);
  const scale = usePDFState((state) => state.scale);
  const text = `${Math.round((scale / REAL_SCALE) * 100)}%`;

  return (
    <span className={classes.zoomField} title="Zoom">
      {text}
      <select
        aria-label={`Zoom: ${text}`}
        onChange={({ currentTarget }) => {
          const { value } = currentTarget;

          if (value === FIT_WIDTH) {
            app.setState({ isFitWidth: true });
          } else {
            app.viewer.current?.setScale(Number(value) * REAL_SCALE);
          }
          // The same level can be chosen again after another change
          currentTarget.value = '';
          app.viewer.current?.focus();
        }}
        value=""
      >
        <option hidden value="">
          {text}
        </option>
        <option value={FIT_WIDTH}>Fit width{isFitWidth ? ' ✓' : ''}</option>
        {LEVELS.map((level) => (
          <option key={level} value={level}>
            {level * 100}%
          </option>
        ))}
      </select>
    </span>
  );
};
