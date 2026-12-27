import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import { goToPage } from '../../../store/viewActions';
import { hasChanges } from '../../../utils/hasChanges';
import { formatPageSize } from '../helpers/formatPageSize';
import classes from './Title.module.css';

/** The name of the file, over the number of the page, that can be changed. */
export const Title: FunctionComponent = () => {
  const app = usePDFApp();
  const count = usePDFState(({ pages }) => pages.length);
  const currentIndex = usePDFState((state) => state.currentIndex);
  const name = usePDFState(
    (state) =>
      state.lockedFile?.name ??
      `${state.file.name || 'PDF'}${hasChanges(state) ? ' •' : ''}`,
  );
  const page = usePDFState(({ pages, status }) =>
    status === 'open' ? pages.at(currentIndex) : undefined,
  );
  const [text, setText] = useState<string>();
  const value = text ?? String(currentIndex + 1);

  function handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      const pageNumber = Number(text);

      if (pageNumber > 0) {
        goToPage(app, pageNumber);
      }
      // So that the keys of the tools work
      app.viewer.current?.focus();
    }
  }

  return (
    <div className={classes.title}>
      {/* The window already tells it */}
      <span aria-hidden className={classes.name}>
        {name}
      </span>
      {page && (
        <label
          className={classes.page}
          title={`Go to a page (this one is ${formatPageSize(page)})`}
        >
          Page{' '}
          <input
            aria-label="Page"
            autoComplete="off"
            inputMode="numeric"
            onBlur={() => setText(undefined)}
            onFocus={({ currentTarget }) => currentTarget.select()}
            onInput={({ currentTarget }) => setText(currentTarget.value)}
            onKeyDown={handleKeyDown}
            style={{ '--length': Math.max(value.length, 1) }}
            type="text"
            value={value}
          />{' '}
          of {count}
        </label>
      )}
    </div>
  );
};
