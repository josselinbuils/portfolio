import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import { goToPage } from '../../../store/viewActions';
import classes from './PageField.module.css';

export const PageField: FunctionComponent = () => {
  const app = usePDFApp();
  const currentIndex = usePDFState((state) => state.currentIndex);
  const count = usePDFState(({ pages }) => pages.length);
  const [text, setText] = useState<string>();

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
    <label className={classes.pageField} title="Page">
      <input
        aria-label="Page"
        inputMode="numeric"
        onBlur={() => setText(undefined)}
        onFocus={({ currentTarget }) => currentTarget.select()}
        onInput={({ currentTarget }) => setText(currentTarget.value)}
        onKeyDown={handleKeyDown}
        style={{ width: `${Math.max(String(count).length, 2) + 1.2}ch` }}
        type="text"
        value={text ?? (count > 0 ? currentIndex + 1 : '')}
      />
      / {count}
    </label>
  );
};
