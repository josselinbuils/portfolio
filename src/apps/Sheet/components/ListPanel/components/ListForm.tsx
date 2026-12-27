import { faArrowPointer } from '@fortawesome/free-solid-svg-icons/faArrowPointer';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Select } from '@/platform/components/Select/Select';

import { getActiveSheet, getSelection } from '../../../store/documentActions';
import { changeValidations, placeValidation } from '../../../store/ruleActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { getReferenceText } from '../../../store/utils/formulaText';
import { type Validation } from '../../../types/Validation';
import { type Range } from '../../../types/Workbook';
import { RangesField } from '../../SidePanel/components/RangesField';
import { useLiveRule } from '../../SidePanel/hooks/useLiveRule';
import panelClasses from '../../SidePanel/SidePanel.module.css';
import {
  createListFormula,
  type ListDraft,
  readListDraft,
} from '../helpers/listDrafts';
import classes from '../ListPanel.module.css';

export type ListFormProps = {
  /** Called as soon as something is changed. */
  onChange: () => void;
  onClose: () => void;
  onGone: () => void;
  selectedRanges: readonly Range[];
  /** Of the active cell, which can be of another kind. */
  validation: undefined | Validation;
};

/** The list is there as soon as it has a value. */
export const ListForm: FunctionComponent<ListFormProps> = ({
  onChange,
  onClose,
  onGone,
  selectedRanges,
  validation,
}) => {
  /** As it was before the form changed it. */
  const [list] = useState(
    validation?.rule.type === 'list' ? validation : undefined,
  );
  const { validations } = useSheetStore(getActiveSheet);
  const { applied, editLive, setApplied } = useLiveRule(
    list,
    validations,
    onGone,
  );
  const [draft, setDraft] = useState(() => readListDraft(list?.rule));
  const [ranges, setRanges] = useState(list?.ranges ?? selectedRanges);
  const [error, setError] = useState<string>();

  function apply(newDraft: ListDraft, newRanges: readonly Range[]) {
    onChange();
    setDraft(newDraft);
    setRanges(newRanges);
    setError(undefined);

    try {
      const formula = createListFormula(newDraft, newRanges);

      if (formula === undefined) {
        return;
      }
      const newValidation: Validation = {
        ...list,
        ranges: newRanges,
        rule: {
          ...list?.rule,
          formulas: [formula],
          hasArrow: list?.rule.hasArrow ?? true,
          isStrict: newDraft.isStrict,
          operator: 'between',
          type: 'list',
        },
      };

      if (placeValidation(newValidation, [applied, list], editLive)) {
        setApplied(newValidation);
      }
    } catch (mistake) {
      setError((mistake as Error).message);
    }
  }

  function change(part: Partial<ListDraft>) {
    apply({ ...draft, ...part }, ranges);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <RangesField
        onChange={(newRanges) => apply(draft, newRanges)}
        ranges={ranges}
      />
      <div className={panelClasses.field}>
        <span>Values</span>
        <Select
          label="Values"
          onChange={(value) => change({ isTyped: value === 'typed' })}
          options={[
            { label: 'Typed here', value: 'typed' },
            { label: 'From cells', value: 'cells' },
          ]}
          value={draft.isTyped ? 'typed' : 'cells'}
        />
        {draft.isTyped ? (
          <textarea
            aria-label="Values, one per line"
            className={classes.values}
            onInput={({ currentTarget }) =>
              change({ texts: currentTarget.value })
            }
            placeholder="One per line"
            rows={6}
            spellcheck={false}
            value={draft.texts}
          />
        ) : (
          <div className={panelClasses.withButton}>
            <input
              aria-invalid={error !== undefined}
              aria-label="Cells of the values"
              autoComplete="off"
              onInput={({ currentTarget }) =>
                change({ source: currentTarget.value })
              }
              placeholder="D1:D9"
              spellcheck={false}
              value={draft.source}
            />
            <button
              aria-label="Take the values of the selected cells"
              onClick={() =>
                change({
                  source: getReferenceText(
                    getSelection(useSheetStore.getState()).ranges[0],
                  ),
                })
              }
              title="Take the values of the selected cells"
              type="button"
            >
              <FontAwesomeIcon icon={faArrowPointer} />
            </button>
          </div>
        )}
      </div>
      {error && (
        <p className={panelClasses.hint} role="alert">
          {error}
        </p>
      )}
      <label className={panelClasses.field}>
        <span />
        <span>
          <input
            checked={draft.isStrict}
            onChange={({ currentTarget }) =>
              change({ isStrict: currentTarget.checked })
            }
            type="checkbox"
          />
          {' Refuse the other values'}
        </span>
      </label>
      {validation && !list && !applied && (
        <p className={panelClasses.hint}>
          The active cell already limits what can be typed, a list replaces it.
        </p>
      )}
      <div className={panelClasses.actions}>
        {applied && (
          <button
            onClick={() =>
              changeValidations((items) =>
                items.filter((item) => item !== applied),
              )
            }
            type="button"
          >
            Remove
          </button>
        )}
        <button className={panelClasses.mainAction} type="submit">
          Done
        </button>
      </div>
    </form>
  );
};
