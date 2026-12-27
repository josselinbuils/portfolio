import cn from 'classnames';
import { type ComponentProps, type FunctionComponent } from 'preact';

import { openPickedFile } from '../../store/fileActions';
import { usePDFApp } from '../../store/PDFApp';
import buttonClasses from '../button.module.css';
import { WorkedPages } from './components/WorkedPages';
import classes from './EmptyState.module.css';

export type EmptyStateProps = {
  coverProps: ComponentProps<'div'>;
  isDraggingFiles: boolean;
};

export const EmptyState: FunctionComponent<EmptyStateProps> = ({
  coverProps,
  isDraggingFiles,
}) => {
  const app = usePDFApp();

  return (
    <div className={classes.emptyState}>
      <WorkedPages isSpread={isDraggingFiles} />
      <div className={classes.text}>
        <h3>Read, edit and sign your PDFs</h3>
        <button
          className={cn(buttonClasses.button, buttonClasses.main, classes.open)}
          onClick={() => void openPickedFile(app)}
          type="button"
        >
          Open a file
        </button>
        <p>or drop one here</p>
      </div>
      {isDraggingFiles && (
        <div className={classes.dropZone} {...coverProps}>
          Drop it to open it
        </div>
      )}
    </div>
  );
};
