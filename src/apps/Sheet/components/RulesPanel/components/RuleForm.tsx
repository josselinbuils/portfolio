import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { Select } from '@/platform/components/Select/Select';

import { getAddress } from '../../../formulas/addresses';
import { useAutoFocus } from '../../../hooks/useAutoFocus';
import { getActiveSheet } from '../../../store/documentActions';
import { changeFormats, createLiveEdit } from '../../../store/ruleActions';
import { useSheetStore } from '../../../store/useSheetStore';
import { parseOperand } from '../../../store/utils/operands';
import { getTopLeft } from '../../../store/utils/ranges';
import { type ConditionalFormat } from '../../../types/ConditionalFormat';
import { type Range } from '../../../types/Workbook';
import { RangesField } from '../../SidePanel/components/RangesField';
import panelClasses from '../../SidePanel/SidePanel.module.css';
import { createOperandReader } from '../helpers/createOperandReader';
import {
  createRule,
  type Draft,
  type DraftKind,
  getFieldLabels,
  KINDS,
  NEW_DRAFT,
  OPERATORS,
  readDraft,
} from '../helpers/drafts';
import { ScaleFields } from './ScaleFields';
import { StyleFields } from './StyleFields';

export type RuleFormProps = {
  /** Missing for a new one. */
  format: ConditionalFormat | undefined;
  onClose: () => void;
  /** Where a new rule goes as long as nothing else is said. */
  selectedRanges: readonly Range[];
};

/** Shows its result in the cells at once. */
export const RuleForm: FunctionComponent<RuleFormProps> = ({
  format,
  onClose,
  selectedRanges,
}) => {
  const formRef = useAutoFocus<HTMLFormElement>();
  const { conditionalFormats } = useSheetStore(getActiveSheet);
  const [editLive] = useState(createLiveEdit);
  const [initialDraft] = useState(() => {
    const state = useSheetStore.getState();

    return (
      (format &&
        readDraft(
          format.rule,
          createOperandReader(
            state.history.present.workbook,
            getActiveSheet(state),
            format.ranges,
          ),
        )) ??
      NEW_DRAFT
    );
  });
  const [draft, setDraft] = useState(initialDraft);
  const [chosenRanges, setChosenRanges] = useState(format?.ranges);
  const [error, setError] = useState<string>();
  /** The one that the sheet has now. */
  const [applied, setApplied] = useState(format);
  const ranges = chosenRanges ?? selectedRanges;
  const fieldLabels = getFieldLabels(draft);
  const operators = OPERATORS[draft.kind];
  const isGone = applied !== undefined && !conditionalFormats.includes(applied);

  // Such as after an undo
  useEffect(() => {
    if (isGone) {
      onClose();
    }
  }, [isGone, onClose]);

  function apply(newDraft: Draft, newRanges: readonly Range[]) {
    const state = useSheetStore.getState();
    const { workbook } = state.history.present;
    const sheet = getActiveSheet(state);
    setDraft(newDraft);
    setError(undefined);

    try {
      const rule =
        format && newDraft === initialDraft
          ? format.rule
          : createRule(newDraft, (text) =>
              parseOperand(text, workbook, sheet, getTopLeft(newRanges[0])),
            );

      if (!rule) {
        return;
      }
      const newFormat = {
        ...format,
        ...(rule !== format?.rule && { origin: undefined }),
        ranges: newRanges,
        rule,
      };

      if (
        changeFormats((formats) => {
          const index = formats.findIndex(
            (item) => item === applied || item === format,
          );

          return index === -1
            ? [newFormat, ...formats]
            : formats.with(index, newFormat);
        }, editLive)
      ) {
        setApplied(newFormat);
        setChosenRanges(newRanges);
      }
    } catch (mistake) {
      setError((mistake as Error).message);
    }
  }

  function change(part: Partial<Draft>) {
    apply({ ...draft, ...part }, ranges);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onClose();
      }}
      ref={formRef}
    >
      <RangesField
        onChange={(newRanges) => {
          setChosenRanges(newRanges);
          apply(draft, newRanges);
        }}
        ranges={ranges}
      />
      <div className={panelClasses.field}>
        <span>Rule</span>
        <Select
          label="Rule"
          onChange={(value) => {
            const kind = value as DraftKind;

            change({
              kind,
              operator: OPERATORS[kind]?.[0].value ?? '',
              texts: [kind === 'rank' ? '10' : '', ''],
            });
          }}
          options={KINDS}
          value={draft.kind}
        />
        {operators && (
          <Select
            label="Condition"
            onChange={(operator) => change({ operator })}
            options={operators}
            value={draft.operator}
          />
        )}
      </div>
      {fieldLabels.map((label, index) => (
        <label className={panelClasses.field} key={label}>
          <span>{label}</span>
          <input
            aria-invalid={error !== undefined}
            autoComplete="off"
            inputMode={draft.kind === 'rank' ? 'numeric' : undefined}
            onInput={({ currentTarget }) =>
              change({ texts: draft.texts.with(index, currentTarget.value) })
            }
            placeholder={
              draft.kind === 'formula'
                ? `=${getAddress(getTopLeft(ranges[0]))}>10`
                : undefined
            }
            spellcheck={false}
            value={draft.texts[index]}
          />
        </label>
      ))}
      {draft.kind === 'rank' && (
        <label className={panelClasses.field}>
          <span />
          <span>
            <input
              checked={draft.isPercent}
              onChange={({ currentTarget }) =>
                change({ isPercent: currentTarget.checked })
              }
              type="checkbox"
            />
            {' % of the values'}
          </span>
        </label>
      )}
      {error && (
        <p className={panelClasses.hint} role="alert">
          {error}
        </p>
      )}
      {draft.kind === 'formula' && !error && (
        <p className={panelClasses.hint}>
          Written for the first cell, the other ones follow.
        </p>
      )}
      {draft.kind === 'colorScale' || draft.kind === 'dataBar' ? (
        <ScaleFields draft={draft} onChange={change} />
      ) : (
        <StyleFields
          onChange={(style) => change({ style })}
          style={draft.style}
        />
      )}
      <div className={panelClasses.actions}>
        {applied && (
          <button
            onClick={() =>
              changeFormats((formats) =>
                formats.filter((item) => item !== applied),
              )
            }
            type="button"
          >
            Delete
          </button>
        )}
        <button className={panelClasses.mainAction} type="submit">
          Done
        </button>
      </div>
    </form>
  );
};
