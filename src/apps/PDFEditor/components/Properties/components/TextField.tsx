import { type FunctionComponent } from 'preact';
import { useId, useState } from 'preact/hooks';

import { setFieldSending } from '../../../store/fieldActions';
import { usePDFApp } from '../../../store/PDFApp';
import fieldClasses from '../../field.module.css';
import classes from '../Properties.module.css';

export type TextFieldProps = {
  label: string;
  onChange: (value: string) => Promise<void>;
  /** Values to choose from, among others. */
  suggestions?: string[];
  value: string;
};

/** Gives the text once it is complete: with Enter, out of the field, or before the document is saved. */
export const TextField: FunctionComponent<TextFieldProps> = ({
  label,
  onChange,
  suggestions = [],
  value,
}) => {
  const app = usePDFApp();
  const listId = useId();
  const [text, setText] = useState<string>();

  async function apply(newText: string): Promise<void> {
    setFieldSending(app);
    setText(undefined);

    if (newText !== value) {
      await onChange(newText);
    }
  }

  return (
    <label className={`${classes.field} ${classes.column}`}>
      <span>{label}</span>
      <input
        autoComplete="off"
        className={fieldClasses.field}
        list={suggestions.length > 0 ? listId : undefined}
        onBlur={() => text !== undefined && void apply(text)}
        onInput={({ currentTarget }) => {
          const newText = currentTarget.value;

          setText(newText);
          setFieldSending(app, async () => apply(newText));
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.stopPropagation();
            // Applies the text, and the keys of the page work again
            app.viewer.current?.focus();
          }
        }}
        type="text"
        value={text ?? value}
      />
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      )}
    </label>
  );
};
