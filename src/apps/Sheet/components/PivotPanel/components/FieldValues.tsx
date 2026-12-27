import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { Select } from '@/platform/components/Select/Select';

import { formatValue } from '../../../formats/formatValue';
import { getShownKeys, sortKeys } from '../../../pivots/helpers/items';
import { type SourceColumn } from '../../../pivots/openSource';
import { useSheetStore } from '../../../store/useSheetStore';
import { type PivotField } from '../../../types/PivotTable';
import classes from '../PivotPanel.module.css';
import { CheckOption } from './CheckOption';

export type FieldValuesProps = {
  blankCaption: string;
  column: SourceColumn;
  field: PivotField;
  /** A filter has no order. */
  hasOrder: boolean;
  onChange: (field: PivotField) => void;
};

const LISTED_VALUES_MAX = 200;
const ORDERS = {
  ascending: 'A to Z',
  descending: 'Z to A',
  own: 'Order of the file',
};
const SEARCHED_VALUES_MIN = 10;

/** Order of a field, and the values that it keeps. */
export const FieldValues: FunctionComponent<FieldValuesProps> = ({
  blankCaption,
  column: { format, group, items, keys: recordKeys },
  field,
  hasOrder,
  onChange,
}) => {
  const usesDates1904 = useSheetStore(
    (state) => state.history.present.workbook.usesDates1904,
  );
  /** Nothing is kept, until a first value is chosen. */
  const [isCleared, setIsCleared] = useState(false);
  const [search, setSearch] = useState('');
  // A group has items that no record uses
  const keys = sortKeys(new Set(recordKeys), items, field);
  const shownKeys = isCleared
    ? new Set<string>()
    : (getShownKeys(field, items) ?? new Set(keys));
  const isWhole = keys.every((key) => shownKeys.has(key));
  const texts = new Map(
    keys.map((key) => [
      key,
      group?.labels.get(key) ??
        formatValue(items.get(key) ?? blankCaption, format, { usesDates1904 })
          .text,
    ]),
  );
  const foundKeys = keys.filter((key) =>
    texts.get(key)?.toLowerCase().includes(search.trim().toLowerCase()),
  );

  function keep(newKeys: readonly string[]) {
    const { shown, ...others } = field;

    setIsCleared(newKeys.length === 0);

    if (newKeys.length > 0) {
      onChange(
        newKeys.length === keys.length ? others : { ...others, shown: newKeys },
      );
    }
  }

  return (
    <>
      {hasOrder && (
        <Select
          label="Order"
          onChange={(order) => {
            const { isDescending, order: ownOrder, ...others } = field;
            onChange({
              ...others,
              ...(order === 'descending' && { isDescending: true }),
            });
          }}
          options={Object.entries(ORDERS)
            .filter(([value]) => value !== 'own' || field.order)
            .map(([value, label]) => ({ label, value }))}
          value={
            field.order
              ? 'own'
              : field.isDescending
                ? 'descending'
                : 'ascending'
          }
        />
      )}
      {keys.length >= SEARCHED_VALUES_MIN && (
        <input
          aria-label="Search a value"
          onInput={({ currentTarget }) => setSearch(currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && search !== '') {
              event.preventDefault();
              setSearch('');
            }
          }}
          placeholder="Search"
          type="search"
          value={search}
        />
      )}
      <div
        aria-label={`Values of ${field.name}`}
        className={classes.values}
        role="group"
      >
        {search.trim() === '' && (
          <CheckOption
            isChecked={isWhole}
            isPartial={!isWhole && shownKeys.size > 0}
            label="All"
            onToggle={() => keep(isWhole ? [] : keys)}
          />
        )}
        {foundKeys.slice(0, LISTED_VALUES_MAX).map((key) => (
          <CheckOption
            isChecked={shownKeys.has(key)}
            key={key}
            label={texts.get(key) ?? ''}
            onToggle={() =>
              keep(
                keys.filter((item) => shownKeys.has(item) !== (item === key)),
              )
            }
          />
        ))}
        {foundKeys.length > LISTED_VALUES_MAX && (
          <p>Search the other values to list them.</p>
        )}
      </div>
    </>
  );
};
