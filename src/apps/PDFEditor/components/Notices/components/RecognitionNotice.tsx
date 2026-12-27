import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { type PDFState, usePDFApp, usePDFState } from '../../../store/PDFApp';
import { recognizeText } from '../../../store/recognitionActions';
import { isScan } from '../../../utils/isScan';
import buttonClasses from '../../button.module.css';
import { ToolButton } from '../../ToolButton';
import classes from '../Notices.module.css';

/** Offers to read the text of the scanned pages, then tells how far it is. */
export const RecognitionNotice: FunctionComponent = () => {
  const app = usePDFApp();
  const isAllowed = usePDFState(
    ({ info }) => info?.permissions.canEdit !== false,
  );
  const isScanned = usePDFState(isCurrentPageScanned);
  const pageCount = usePDFState(({ pages }) => pages.length);
  const recognition = usePDFState((state) => state.recognition);
  const [isClosed, setIsClosed] = useState(false);
  /** Stays from a page to the next one: the pages would move each time. */
  const [isOffered, setIsOffered] = useState(false);
  const isRunning = recognition !== undefined;

  useEffect(
    () => setIsOffered((value) => isScanned || (value && !isRunning)),
    [isRunning, isScanned],
  );

  if (recognition) {
    return (
      <div className={classes.notice}>
        <span>{recognition.label}</span>
        <progress aria-label={recognition.label} value={recognition.progress} />
        <button
          className={buttonClasses.button}
          onClick={recognition.stop}
          type="button"
        >
          Stop
        </button>
      </div>
    );
  }
  if (!isOffered || isClosed) {
    return null;
  }
  return (
    <div className={classes.notice}>
      <span>Scanned page: the text is a picture.</span>
      {isAllowed && (
        <button
          className={buttonClasses.button}
          disabled={!isScanned}
          onClick={() => void recognizeText(app, 'page')}
          type="button"
        >
          Recognize the text
        </button>
      )}
      {isAllowed && pageCount > 1 && (
        <button
          className={buttonClasses.button}
          onClick={() => void recognizeText(app, 'scans')}
          type="button"
        >
          All scanned pages
        </button>
      )}
      <ToolButton
        className={classes.close}
        icon={faXmark}
        label="Close"
        onClick={() => setIsClosed(true)}
      />
    </div>
  );
};

function isCurrentPageScanned({
  contents,
  currentIndex,
  pages,
}: PDFState): boolean {
  const page = pages.at(currentIndex);
  const content = page && contents[page.id];

  return page !== undefined && content !== undefined && isScan(page, content);
}
