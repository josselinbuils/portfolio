import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Select } from '@/platform/components/Select/Select';

import { type Kind, type Sender } from '../../interfaces';
import { KINDS, SENDERS } from '../../utils/descriptions';
import { type Filters, type Period } from '../../utils/filterEntries';
import classes from './FilterBar.module.css';

const ALL_KINDS = Object.keys(KINDS) as Kind[];

const PERIODS: { label: string; value: Period }[] = [
  { label: 'Today', value: 'today' },
  { label: 'Last 24 hours', value: '24-hours' },
  { label: 'Last 7 days', value: '7-days' },
  { label: 'Last 30 days', value: 'all' },
];

const SENDER_OPTIONS = [
  { label: 'From anyone', value: 'all' },
  ...Object.entries(SENDERS).map(([value, label]) => ({
    label: `From ${label}`,
    value,
  })),
];

export type FilterBarProps = {
  /** How many entries there are of each kind. */
  counts: Partial<Record<Kind, number>>;
  filters: Filters;
  /** The entries are the ones of a charge. */
  hasCharge: boolean;
  onChange: (changes: Partial<Filters>) => void;
  /** Undefined when there is nothing to download. */
  onDownload?: () => void;
};

export const FilterBar: FunctionComponent<FilterBarProps> = ({
  counts,
  filters: { kinds, onlyProblems, period, search, sender },
  hasCharge,
  onChange,
  onDownload,
}) => (
  <search className={classes.filters}>
    <div className={classes.row}>
      <Select
        className={classes.select}
        disabled={hasCharge}
        label="Period"
        onChange={(value) => onChange({ period: value as Period })}
        options={
          hasCharge ? [{ label: 'During the charge', value: period }] : PERIODS
        }
        value={period}
      />
      <Select
        className={classes.select}
        label="Sender"
        onChange={(value) => onChange({ sender: value as 'all' | Sender })}
        options={SENDER_OPTIONS}
        value={sender}
      />
      <input
        aria-label="Search"
        onInput={({ currentTarget }) =>
          onChange({ search: currentTarget.value })
        }
        placeholder="Search in the messages"
        type="search"
        value={search}
      />
      <button disabled={!onDownload} onClick={onDownload} type="button">
        <FontAwesomeIcon icon={faDownload} /> Download
      </button>
    </div>
    <div className={classes.row}>
      {ALL_KINDS.map((kind) => {
        const isShown = kinds.includes(kind);
        return (
          <button
            aria-pressed={isShown}
            key={kind}
            onClick={() =>
              onChange({
                kinds: isShown
                  ? kinds.filter((other) => other !== kind)
                  : [...kinds, kind],
              })
            }
            type="button"
          >
            {KINDS[kind]} <span>{counts[kind] ?? 0}</span>
          </button>
        );
      })}
      <label>
        <input
          checked={onlyProblems}
          onChange={({ currentTarget }) =>
            onChange({ onlyProblems: currentTarget.checked })
          }
          type="checkbox"
        />
        Only problems
      </label>
    </div>
  </search>
);
