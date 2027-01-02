import { type FunctionComponent } from 'preact';

import modalClasses from '@/platform/components/Modal/Modal.module.css';

import classes from '../LibraryDialog.module.css';

export type SearchFieldProps = {
  onChange: (query: string) => void;
  onSubmit?: () => void;
  placeholder: string;
  query: string;
};

export const SearchField: FunctionComponent<SearchFieldProps> = ({
  onChange,
  onSubmit,
  placeholder,
  query,
}) => (
  <form
    className={modalClasses.field}
    onSubmit={(event) => {
      event.preventDefault();
      onSubmit?.();
    }}
  >
    <input
      aria-label="Search a part"
      autoComplete="off"
      className={classes.search}
      onInput={({ currentTarget }) => onChange(currentTarget.value)}
      placeholder={placeholder}
      spellcheck={false}
      type="search"
      value={query}
    />
  </form>
);
