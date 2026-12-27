import { getFrameBox } from '../engine/core/geometry';
import { type PDFApp } from './PDFApp';

/** Goes to the next result, or to the previous one with a negative step. */
export function moveInSearch(app: PDFApp, step: number): void {
  const { search } = app.getState();

  if (search && search.matches.length > 0) {
    showMatch(
      app,
      (search.activeIndex + step + search.matches.length) %
        search.matches.length,
    );
  }
}

/** Shows the field of the search, where what was searched is selected. */
export function openSearch({ searchField, setState }: PDFApp): void {
  setState(({ search }) => ({
    search: search ?? { activeIndex: -1, isOver: true, matches: [], query: '' },
  }));
  searchField.current?.select();
}

/** Searches the whole document, and goes to the first result from the current page on. */
export async function searchText(app: PDFApp, query: string): Promise<void> {
  const { engine, getState, setState } = app;
  const { currentIndex, openId, pages, search } = getState();
  const isSameQuery = search?.query === query;
  const activeIndex = isSameQuery ? search.activeIndex : -1;
  const isObsolete = () =>
    getState().search?.query !== query || getState().openId !== openId;
  let nextIndex = query.trim() === '' ? undefined : 0;

  // The previous results stay until the new ones come
  setState({
    search: {
      activeIndex,
      isOver: nextIndex === undefined,
      matches: isSameQuery ? search.matches : [],
      query,
    },
  });
  const matches: NonNullable<typeof search>['matches'] = [];

  while (nextIndex !== undefined) {
    const result = await engine.searchText(query, nextIndex);

    if (isObsolete()) {
      return;
    }
    matches.push(...result.matches);
    ({ nextIndex } = result);

    if (!isSameQuery) {
      update(false);
    }
  }
  update(true);

  function update(isOver: boolean): void {
    const current = getState().search;

    if (!current) {
      return;
    }
    setState({ search: { ...current, isOver, matches: [...matches] } });

    if (current.activeIndex === -1) {
      const index = matches.findIndex(
        ({ pageId }) =>
          pages.findIndex(({ id }) => id === pageId) >= currentIndex,
      );

      if (index !== -1 || (isOver && matches.length > 0)) {
        showMatch(app, Math.max(index, 0));
      }
    } else if (isOver && current.activeIndex >= matches.length) {
      setState({
        search: {
          ...current,
          activeIndex: matches.length - 1,
          isOver,
          matches,
        },
      });
    }
  }
}

function showMatch({ getState, setState }: PDFApp, index: number): void {
  const { search } = getState();
  const match = search?.matches.at(index);

  if (search && match) {
    setState({
      scrollRequest: {
        box: getFrameBox(match.frames[0]),
        pageId: match.pageId,
      },
      search: { ...search, activeIndex: index },
    });
  }
}
