import { faArrowPointer } from '@fortawesome/free-solid-svg-icons/faArrowPointer';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { getSelection } from '../../../store/documentActions';
import { useSheetStore } from '../../../store/useSheetStore';
import {
  getRangesText,
  parseRangesText,
} from '../../../store/utils/rangesText';
import { type Range } from '../../../types/Workbook';
import classes from '../SidePanel.module.css';

export type RangesFieldProps = {
  onChange: (ranges: readonly Range[]) => void;
  ranges: readonly Range[];
};

/** Cells that a rule is about. */
export const RangesField: FunctionComponent<RangesFieldProps> = ({
  onChange,
  ranges,
}) => {
  const [text, setText] = useState<string>();

  return (
    <div className={classes.field}>
      <span>Cells</span>
      <div className={classes.withButton}>
        <input
          aria-invalid={text !== undefined && !parseRangesText(text)}
          aria-label="Cells"
          autoComplete="off"
          onBlur={() => {
            if (text !== undefined && parseRangesText(text)) {
              setText(undefined);
            }
          }}
          onInput={({ currentTarget }) => {
            const newRanges = parseRangesText(currentTarget.value);
            setText(currentTarget.value);

            if (newRanges) {
              onChange(newRanges);
            }
          }}
          placeholder="A1:B10"
          spellcheck={false}
          value={text ?? getRangesText(ranges)}
        />
        <button
          aria-label="Use the selected cells"
          onClick={() => {
            setText(undefined);
            onChange(getSelection(useSheetStore.getState()).ranges);
          }}
          title="Use the selected cells"
          type="button"
        >
          <FontAwesomeIcon icon={faArrowPointer} />
        </button>
      </div>
    </div>
  );
};
