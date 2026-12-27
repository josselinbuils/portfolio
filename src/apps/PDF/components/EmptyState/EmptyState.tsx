import { type FunctionComponent } from 'preact';

import { openPickedFile } from '../../store/fileActions';
import { usePDFApp } from '../../store/PDFApp';
import classes from './EmptyState.module.css';

export const EmptyState: FunctionComponent = () => {
  const app = usePDFApp();

  return (
    <p className={classes.emptyState}>
      Drop a PDF here or{' '}
      <button onClick={() => void openPickedFile(app)} type="button">
        open a file
      </button>
    </p>
  );
};
