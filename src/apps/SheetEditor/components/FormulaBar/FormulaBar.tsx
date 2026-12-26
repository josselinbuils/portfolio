import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import {
  cancelEditing,
  commitEditing,
  getActiveText,
  setEditing,
  startEditing,
} from '../../store/editingActions';
import { useSheetStore } from '../../store/useSheetStore';
import { FormulaField } from '../FormulaField/FormulaField';
import { NameBox } from './components/NameBox';
import classes from './FormulaBar.module.css';

export type FormulaBarProps = {
  onDone: () => void;
};

export const FormulaBar: FunctionComponent<FormulaBarProps> = ({ onDone }) => {
  const activeText = useSheetStore(getActiveText);
  const editing = useSheetStore((state) => state.editing);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  return (
    <div className={classes.formulaBar}>
      <NameBox onDone={onDone} />
      {editing && (
        <div className={classes.buttons}>
          <button
            aria-label="Cancel"
            onClick={() => {
              cancelEditing();
              onDone();
            }}
            // The field keeps the keyboard until the click
            onMouseDown={(event) => event.preventDefault()}
            title="Cancel (Escape)"
            type="button"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
          <button
            aria-label="Confirm"
            onClick={() => {
              if (commitEditing()) {
                onDone();
              }
            }}
            onMouseDown={(event) => event.preventDefault()}
            title="Confirm (Enter)"
            type="button"
          >
            <FontAwesomeIcon icon={faCheck} />
          </button>
        </div>
      )}
      <FormulaField
        areArrowsFree
        className={classes.field}
        inputRef={inputRef}
        label="Content of the cell"
        onDone={onDone}
        onFocus={() => {
          if (!useSheetStore.getState().editing) {
            startEditing();
          }
        }}
        onType={(text) => (editing ? setEditing({ text }) : startEditing(text))}
        text={editing?.text ?? activeText}
      />
    </div>
  );
};
