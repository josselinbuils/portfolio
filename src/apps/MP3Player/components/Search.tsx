import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlass';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { SEARCH_MAX_LENGTH } from '../constants';
import { type Design } from '../interfaces/Design';
import baseClasses from '../MP3Player.module.css';

export type SearchProps = Pick<Design, 'classes'> & {
  /** Called with an empty text once the field is emptied. */
  onSearch: (text: string) => void;
  search: string;
};

export const Search: FunctionComponent<SearchProps> = ({
  classes,
  onSearch,
  search,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  // Empties the field when a station is chosen
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.value = search;
    }
  }, [search]);

  return (
    <form
      className={cn(baseClasses.search, classes.search)}
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(inputRef.current?.value.trim() ?? '');
      }}
      role="search"
    >
      <button aria-label="Search" type="submit">
        <FontAwesomeIcon icon={faMagnifyingGlass} />
      </button>
      <input
        aria-label="Artist, title or style"
        autoComplete="off"
        enterKeyHint="search"
        maxLength={SEARCH_MAX_LENGTH}
        onInput={({ currentTarget }) => {
          if (currentTarget.value === '') {
            onSearch('');
          }
        }}
        placeholder="Artist, title or style"
        ref={inputRef}
        type="search"
      />
    </form>
  );
};
