import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { type KnownPivot } from '../../../pivots/areas';
import { showError } from '../../../store/documentActions';
import { changePivotSource } from '../../../store/pivotActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getSourceText, readSourceText } from '../helpers/sourceText';
import classes from '../PivotPanel.module.css';

export type SourceFieldProps = { pivot: KnownPivot };

/** Address of what the pivot table reads. */
export const SourceField: FunctionComponent<SourceFieldProps> = ({ pivot }) => {
  const { source } = pivot.definition;
  const workbook = useSheetStore((state) => state.history.present.workbook);
  const currentText = getSourceText(source, workbook);
  const [text, setText] = useState<string>();

  function change() {
    if (text !== undefined && text !== currentText) {
      try {
        changePivotSource(pivot, readSourceText(text, source, workbook));
      } catch (error) {
        showError(error);
      }
    }
    setText(undefined);
  }

  return (
    <label className={classes.source}>
      Source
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
        spellcheck={false}
        title="Cells or table, with the names of the columns in the first row"
        value={text ?? currentText}
      />
    </label>
  );
};
