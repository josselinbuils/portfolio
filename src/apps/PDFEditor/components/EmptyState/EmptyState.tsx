import { type FunctionComponent } from 'preact';

import { openPickedFile, openSample } from '../../store/fileActions';
import { usePDFApp } from '../../store/PDFApp';
import classes from './EmptyState.module.css';

export const EmptyState: FunctionComponent = () => {
  const app = usePDFApp();

  return (
    <p className={classes.emptyState}>
      Drop a PDF here,{' '}
      <button onClick={() => void openPickedFile(app)} type="button">
        open a file
      </button>{' '}
      or{' '}
      <button onClick={() => void openSample(app)} type="button">
        the sample
      </button>
    </p>
  );
};
