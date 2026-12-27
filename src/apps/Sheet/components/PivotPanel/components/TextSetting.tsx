import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import classes from '../PivotPanel.module.css';

export type TextSettingProps = {
  label: string;
  /** Once another text is typed. */
  onChange: (text: string) => void;
  placeholder?: string;
  title?: string;
  value: string;
};

export const TextSetting: FunctionComponent<TextSettingProps> = ({
  label,
  onChange,
  placeholder,
  title,
  value,
}) => {
  const [text, setText] = useState<string>();

  function change() {
    if (text !== undefined && text !== value) {
      onChange(text);
    }
    setText(undefined);
  }

  return (
    <label className={classes.setting}>
      {label}
      <input
        autoComplete="off"
        onBlur={change}
        onInput={({ currentTarget }) => setText(currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            change();
          } else if (event.key === 'Escape' && text !== undefined) {
            event.preventDefault();
            setText(undefined);
          }
        }}
        placeholder={placeholder}
        spellcheck={false}
        title={title}
        value={text ?? value}
      />
    </label>
  );
};
