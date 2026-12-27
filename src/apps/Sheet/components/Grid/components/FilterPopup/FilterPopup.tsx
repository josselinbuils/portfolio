import { faArrowDownAZ } from '@fortawesome/free-solid-svg-icons/faArrowDownAZ';
import { faArrowDownZA } from '@fortawesome/free-solid-svg-icons/faArrowDownZA';
import { type FunctionComponent } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Select } from '@/platform/components/Select/Select';

import { getActiveSheet } from '../../../../store/documentActions';
import {
  getListRange,
  setCriterion,
  sortList,
} from '../../../../store/filterActions';
import { useSheetStore } from '../../../../store/useSheetStore';
import { getStyleIndex } from '../../../../store/utils/cells';
import { type ListFilter } from '../../../../store/utils/filters';
import classes from './FilterPopup.module.css';
import {
  type ConditionKind,
  CONDITIONS,
  createConditionCriterion,
  readCondition,
} from './helpers/conditions';
import { createCriterion, getFilterItems } from './helpers/getFilterItems';

export type FilterPopupProps = {
  filter: ListFilter;
  /** Of the column in the list. */
  index: number;
  onClose: () => void;
};

/** More would be slow to show, and to read. */
const SHOWN_ITEMS_MAX = 300;

/** Sorts and filters a list by one of its columns. */
export const FilterPopup: FunctionComponent<FilterPopupProps> = ({
  filter: savedFilter,
  index,
  onClose,
}) => {
  const formRef = useRef<HTMLFormElement>(null);
  const sheet = useSheetStore(getActiveSheet);
  const workbook = useSheetStore((state) => state.history.present.workbook);
  const filter = useMemo(
    () => ({ ...savedFilter, range: getListRange(sheet, savedFilter) }),
    [savedFilter, sheet],
  );
  const { criterion } = filter.columns.get(index) ?? {};
  const { left, top } = filter.range;
  const format =
    workbook.styles[
      getStyleIndex(sheet, { column: left + index, row: top + 1 })
    ].format;
  const condition = readCondition(criterion, format, workbook);
  const items = useMemo(
    () => getFilterItems(workbook, sheet, filter, index),
    [filter, index, sheet, workbook],
  );
  const [checkedLabels, setCheckedLabels] = useState(
    () =>
      new Set(
        items.filter(({ isChecked }) => isChecked).map(({ label }) => label),
      ),
  );
  const [kind, setKind] = useState<'values' | ConditionKind>(
    condition?.kind ?? 'values',
  );
  const [search, setSearch] = useState('');
  const [texts, setTexts] = useState(condition?.texts ?? ['', '']);
  const foundItems = items.filter(({ label }) =>
    label.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const checkedItems = foundItems.filter(({ label }) =>
    checkedLabels.has(label),
  );
  const fieldLabels = kind === 'between' ? ['From', 'To'] : ['Value'];
  const canApply =
    kind === 'values'
      ? checkedItems.length > 0
      : kind === 'equal' ||
        kind === 'notEqual' ||
        fieldLabels.every((_, fieldIndex) => texts[fieldIndex].trim() !== '');

  // A phone would open its keyboard over the list
  useEffect(() => {
    if (!matchMedia('(pointer: coarse)').matches) {
      formRef.current?.querySelector('input')?.focus();
    }
  }, [kind]);

  function check(labels: readonly string[], isChecked: boolean) {
    const newLabels = new Set(checkedLabels);

    for (const label of labels) {
      if (isChecked) {
        newLabels.add(label);
      } else {
        newLabels.delete(label);
      }
    }
    setCheckedLabels(newLabels);
  }

  function apply() {
    onClose();
    setCriterion(
      filter,
      index,
      kind !== 'values'
        ? createConditionCriterion(
            { kind, texts: [texts[0], texts[1]] },
            workbook,
          )
        : checkedItems.length < items.length
          ? createCriterion(checkedItems)
          : undefined,
    );
  }

  return (
    <form
      className={classes.filterPopup}
      onSubmit={(event) => {
        event.preventDefault();

        if (canApply) {
          apply();
        }
      }}
      ref={formRef}
    >
      <div className={classes.row}>
        {[false, true].map((isDescending) => (
          <button
            key={String(isDescending)}
            onClick={() => {
              onClose();
              sortList(filter, index, isDescending);
            }}
            type="button"
          >
            <FontAwesomeIcon
              icon={isDescending ? faArrowDownZA : faArrowDownAZ}
            />
            {isDescending ? 'Z to A' : 'A to Z'}
          </button>
        ))}
      </div>
      {criterion && criterion.type !== 'values' && !condition && (
        <p>
          The file filters this column in a way that cannot be changed here,
          only replaced or cleared.
        </p>
      )}
      <Select
        label="Rows to show"
        onChange={(newKind) => setKind(newKind as ConditionKind)}
        options={[{ label: 'Chosen values', value: 'values' }, ...CONDITIONS]}
        value={kind}
      />
      {kind === 'values' ? (
        <>
          <input
            aria-label="Search the values"
            onInput={({ currentTarget }) => setSearch(currentTarget.value)}
            placeholder="Search"
            value={search}
          />
          <div className={classes.row}>
            {[true, false].map((isChecked) => (
              <button
                key={String(isChecked)}
                onClick={() =>
                  check(
                    foundItems.map(({ label }) => label),
                    isChecked,
                  )
                }
                type="button"
              >
                {isChecked ? 'All' : 'None'}
              </button>
            ))}
            <output>{`${checkedItems.length} of ${items.length}`}</output>
          </div>
          <ul>
            {foundItems.slice(0, SHOWN_ITEMS_MAX).map(({ label }) => (
              <li key={label}>
                <label>
                  <input
                    checked={checkedLabels.has(label)}
                    onChange={({ currentTarget }) =>
                      check([label], currentTarget.checked)
                    }
                    type="checkbox"
                  />
                  <span>{label || '(Blank)'}</span>
                </label>
              </li>
            ))}
            {foundItems.length > SHOWN_ITEMS_MAX && (
              <li>{`Search to see the ${foundItems.length - SHOWN_ITEMS_MAX} others.`}</li>
            )}
            {foundItems.length === 0 && <li>No value.</li>}
          </ul>
        </>
      ) : (
        fieldLabels.map((label, fieldIndex) => (
          <input
            aria-label={label}
            key={label}
            onInput={({ currentTarget }) =>
              setTexts(texts.with(fieldIndex, currentTarget.value))
            }
            placeholder={label}
            value={texts[fieldIndex]}
          />
        ))
      )}
      <div className={classes.row}>
        <button
          disabled={!criterion}
          onClick={() => {
            onClose();
            setCriterion(filter, index, undefined);
          }}
          type="button"
        >
          Clear
        </button>
        <button className={classes.apply} disabled={!canApply} type="submit">
          Apply
        </button>
      </div>
    </form>
  );
};
