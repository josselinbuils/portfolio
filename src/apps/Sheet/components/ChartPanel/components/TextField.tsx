import { type FunctionComponent } from 'preact';

export type TextFieldProps = {
  label: string;
  /** Once the text is typed. */
  onCommit: (text: string) => void;
  /** Gives the keyboard back to the cells. */
  onDone: () => void;
  placeholder?: string;
  value: string;
};

export const TextField: FunctionComponent<TextFieldProps> = ({
  label,
  onCommit,
  onDone,
  placeholder,
  value,
}) => (
  <input
    aria-label={label}
    autoComplete="off"
    defaultValue={value}
    // Shows the new value when it changes elsewhere
    key={value}
    onBlur={({ currentTarget }) => {
      if (currentTarget.value !== value) {
        onCommit(currentTarget.value);
      }
    }}
    onKeyDown={(event) => {
      const { ctrlKey, currentTarget, key, metaKey } = event;
      const isSaving = (ctrlKey || metaKey) && key.toLowerCase() === 's';

      if (key === 'Enter') {
        event.preventDefault();
      }
      if (key === 'Enter' || isSaving) {
        currentTarget.blur();
        onDone();
      }
    }}
    placeholder={placeholder}
    spellcheck={false}
  />
);
