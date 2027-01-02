import { type FunctionComponent } from 'preact';
import { useId, useState } from 'preact/hooks';

import { Select } from '@/platform/components/Select/Select';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

import { type Kind, type Sender } from '../../../interfaces';
import { KINDS, SENDERS } from '../../../utils/descriptions';
import { type Filters, type Period } from '../../../utils/filterEntries';
import { Icon } from '../../Icon/Icon';
import { Pill } from '../../Pill/Pill';
import classes from './LogToolbar.module.css';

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

export type LogToolbarProps = {
  counts: Partial<Record<Kind, number>>;
  filters: Filters;
  onChange: (changes: Partial<Filters>) => void;
  /** Undefined when there is nothing to download. */
  onDownload?: () => void;
};

export const LogToolbar: FunctionComponent<LogToolbarProps> = ({
  counts,
  filters,
  onChange,
  onDownload,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const popoverId = useId();
  const { kinds, onlyProblems, period, search, sender } = filters;

  // The browser closes the filters, and the keys are not for the window meanwhile
  useKeyMap({ Escape: () => false }, isOpen, 2);

  return (
    <search className={classes.toolbar}>
      <label>
        <Icon name="search" />
        <input
          aria-label="Search the messages"
          onInput={({ currentTarget }) =>
            onChange({ search: currentTarget.value })
          }
          placeholder="Search the messages"
          type="search"
          value={search}
        />
      </label>
      <Pill
        isPressed={onlyProblems}
        onClick={() => onChange({ onlyProblems: !onlyProblems })}
      >
        Problems only
      </Pill>
      <Pill icon="filter" popovertarget={popoverId}>
        {summarise(filters)}
      </Pill>
      <div
        aria-label="Filters"
        className={classes.filters}
        id={popoverId}
        onToggle={({ newState }) => setIsOpen(newState === 'open')}
        popover="auto"
        role="group"
      >
        <div className={classes.selects}>
          <Select
            className={classes.select}
            label="Period"
            onChange={(value) => onChange({ period: value as Period })}
            options={PERIODS}
            value={period}
          />
          <Select
            className={classes.select}
            label="Sender"
            onChange={(value) => onChange({ sender: value as 'all' | Sender })}
            options={SENDER_OPTIONS}
            value={sender}
          />
        </div>
        {ALL_KINDS.map((kind) => (
          <label key={kind}>
            <input
              checked={kinds.includes(kind)}
              onChange={({ currentTarget }) =>
                onChange({
                  kinds: currentTarget.checked
                    ? [...kinds, kind]
                    : kinds.filter((other) => other !== kind),
                })
              }
              type="checkbox"
            />
            {KINDS[kind]}
            <span>{counts[kind] ?? 0}</span>
          </label>
        ))}
      </div>
      <Pill
        aria-label="Download these messages"
        disabled={!onDownload}
        icon="download"
        onClick={onDownload}
        title="Download these messages"
      />
    </search>
  );
};

function summarise({ kinds, period, sender }: Filters): string {
  const hiddenCount = ALL_KINDS.length - kinds.length;

  return [
    PERIODS.find(({ value }) => value === period)?.label,
    sender !== 'all' && `from ${SENDERS[sender]}`,
    hiddenCount > 0 &&
      `${hiddenCount} ${hiddenCount > 1 ? 'kinds' : 'kind'} hidden`,
  ]
    .filter(Boolean)
    .join(', ');
}
