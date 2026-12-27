import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faChevronUp } from '@fortawesome/free-solid-svg-icons/faChevronUp';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { attempt } from '../../store/messages';
import { usePDFApp, usePDFState } from '../../store/PDFApp';
import { moveInSearch, searchText } from '../../store/searchActions';
import fieldClasses from '../field.module.css';
import { ToolButton } from '../ToolButton';
import classes from './SearchBar.module.css';

const QUIET_MS = 200;

export const SearchBar: FunctionComponent = () => {
  const app = usePDFApp();
  const pages = usePDFState((state) => state.pages);
  const search = usePDFState((state) => state.search);
  const inputRef = useRef<HTMLInputElement>(null);
  const isOpen = search !== undefined;
  const query = search?.query;

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.select();
    }
  }, [isOpen]);

  // The results change with the text and the pages of the document
  useEffect(() => {
    if (query) {
      const timeout = setTimeout(
        () => void attempt(app, async () => searchText(app, query)),
        QUIET_MS,
      );
      return () => clearTimeout(timeout);
    }
  }, [app, pages, query]);

  if (!search) {
    return null;
  }
  const { activeIndex, isOver, matches } = search;

  function close(): void {
    app.setState({ search: undefined });
    app.viewer.current?.focus();
  }

  function getCount(): string {
    if (!query) {
      return '';
    }
    if (matches.length === 0) {
      return isOver ? 'No result' : 'Searching…';
    }
    return `${activeIndex + 1} / ${matches.length}${isOver ? '' : '+'}`;
  }

  return (
    <search className={classes.searchBar}>
      <input
        aria-label="Find in the document"
        className={fieldClasses.field}
        onInput={({ currentTarget }) =>
          app.setState({
            search: {
              activeIndex: -1,
              isOver: false,
              matches: [],
              query: currentTarget.value,
            },
          })
        }
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            moveInSearch(app, event.shiftKey ? -1 : 1);
          } else if (event.key === 'Escape') {
            event.stopPropagation();
            close();
          }
        }}
        placeholder="Find"
        ref={inputRef}
        type="text"
        value={query}
      />
      <output className={classes.count}>{getCount()}</output>
      <ToolButton
        disabled={matches.length === 0}
        icon={faChevronUp}
        keys="CtrlCmd+Shift+G"
        label="Previous result"
        onClick={() => moveInSearch(app, -1)}
      />
      <ToolButton
        disabled={matches.length === 0}
        icon={faChevronDown}
        keys="CtrlCmd+G"
        label="Next result"
        onClick={() => moveInSearch(app, 1)}
      />
      <ToolButton icon={faXmark} label="Close the search" onClick={close} />
    </search>
  );
};
