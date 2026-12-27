import { type FunctionComponent } from 'preact';

import classes from '../Browser.module.css';

export type NameInputProps = {
  name: string;
  /** Without a new name when it did not change. */
  onClose: (newName?: string) => void;
};

/** Replaces a name while it is changed. */
export const NameInput: FunctionComponent<NameInputProps> = ({
  name,
  onClose,
}) => (
  <input
    aria-label={`New name of ${name}`}
    className={classes.input}
    defaultValue={name}
    onBlur={({ currentTarget }) => {
      const newName = currentTarget.value.trim();
      onClose(newName === '' || newName === name ? undefined : newName);
    }}
    onKeyDown={(event) => {
      // The keys are not shortcuts here
      event.stopPropagation();

      if (event.key === 'Escape') {
        event.currentTarget.value = name;
      }
      if (['Enter', 'Escape'].includes(event.key)) {
        event.currentTarget.blur();
      }
    }}
    ref={selectText}
  />
);

function selectText(input: HTMLInputElement | null): void {
  input?.select();
}
