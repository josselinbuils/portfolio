import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { getAddress } from '../../../formulas/addresses';
import { getSelection } from '../../../store/documentActions';
import { goTo } from '../../../store/sheetActions';
import { useSheetStore } from '../../../store/useSheetStore';
import classes from '../FormulaBar.module.css';

export type NameBoxProps = {
  onDone: () => void;
};

/** Address of the active cell, or the one to go to. */
export const NameBox: FunctionComponent<NameBoxProps> = ({ onDone }) => {
  const address = useSheetStore((state) =>
    getAddress(state.editing?.position ?? getSelection(state).active),
  );
  const [text, setText] = useState<string>();

  return (
    <input
      aria-label="Name box"
      autoComplete="off"
      className={classes.nameBox}
      onBlur={() => setText(undefined)}
      onClick={({ currentTarget }) => {
        if (text === undefined) {
          currentTarget.select();
        }
      }}
      onInput={({ currentTarget }) => setText(currentTarget.value)}
      onKeyDown={(event) => {
        const { key } = event;

        if (key === 'Escape' || (key === 'Enter' && goTo(text ?? address))) {
          // The cells would receive the key
          event.preventDefault();
          event.currentTarget.blur();
          onDone();
        }
      }}
      spellcheck={false}
      title="Go to a cell, a range or a name"
      value={text ?? address}
    />
  );
};
