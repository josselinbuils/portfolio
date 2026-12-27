import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect } from 'preact/hooks';

import { attempt } from '../../store/messages';
import { usePDFApp, usePDFState } from '../../store/PDFApp';
import {
  moveInSearch,
  openSearch,
  searchText,
} from '../../store/searchActions';
import { formatKeys } from '../AppMenu/useAppMenu';
import { Icon } from '../Icon';
import { ToolButton } from '../ToolButton';
import classes from './SearchBar.module.css';

export type SearchBarProps = {
  /** Over the pages, only there during a search. */
  isFloating?: boolean;
};

const NO_SEARCH = { activeIndex: -1, isOver: true, matches: [], query: '' };
const QUIET_MS = 200;

export const SearchBar: FunctionComponent<SearchBarProps> = ({
  isFloating = false,
}) => {
  const app = usePDFApp();
  const pages = usePDFState((state) => state.pages);
  const { activeIndex, isOver, matches, query } = usePDFState(
    ({ search }) => search ?? NO_SEARCH,
  );

  // At once, as phones only open their keyboard during a touch
  useLayoutEffect(() => {
    if (isFloating && !app.getState().search?.query) {
      app.searchField.current?.focus();
    }
  }, [app, isFloating]);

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

  function close(): void {
    app.setState({ search: undefined });
    app.viewer.current?.focus();
  }

  function getCount(): string {
    if (matches.length === 0) {
      return isOver ? 'No result' : 'Searching…';
    }
    return `${activeIndex + 1} / ${matches.length}${isOver ? '' : '+'}`;
  }

  return (
    <search
      className={cn(classes.searchBar, {
        [classes.floating]: isFloating,
        [classes.used]: query,
      })}
    >
      <label
        className={classes.field}
        title={`Search the document (${formatKeys('CtrlCmd+F')})`}
      >
        <Icon name="search" size={16} />
        <input
          aria-label="Search the document"
          autoComplete="off"
          onBlur={() => {
            if (!app.getState().search?.query) {
              app.setState({ search: undefined });
            }
          }}
          onFocus={() => openSearch(app)}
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
          placeholder="Search"
          ref={app.searchField}
          type="text"
          value={query}
        />
        {query && <output>{getCount()}</output>}
      </label>
      {(query || isFloating) && (
        <>
          <ToolButton
            disabled={matches.length === 0}
            icon="up"
            keys="CtrlCmd+Shift+G"
            label="Previous result"
            onClick={() => moveInSearch(app, -1)}
          />
          <ToolButton
            disabled={matches.length === 0}
            icon="down"
            keys="CtrlCmd+G"
            label="Next result"
            onClick={() => moveInSearch(app, 1)}
          />
          <ToolButton
            icon="close"
            keys="Escape"
            label="Close the search"
            onClick={close}
          />
        </>
      )}
    </search>
  );
};
