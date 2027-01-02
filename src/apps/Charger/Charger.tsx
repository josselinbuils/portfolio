import { useMemo, useState } from 'preact/hooks';

import { Spinner } from '@/platform/components/Spinner/Spinner';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { download } from '@/platform/utils/download';

import classes from './Charger.module.css';
import { ChargeDetail } from './components/ChargeDetail/ChargeDetail';
import { ChargeList } from './components/ChargeList/ChargeList';
import { FilterBar } from './components/FilterBar/FilterBar';
import { LevelIcon } from './components/LevelIcon/LevelIcon';
import { StatePanel } from './components/StatePanel/StatePanel';
import { Timeline } from './components/Timeline/Timeline';
import { useLog } from './hooks/useLog';
import { type Kind } from './interfaces';
import { buildJournal } from './utils/buildJournal';
import { filterEntries, type Filters } from './utils/filterEntries';
import { serialiseEntries } from './utils/serialiseEntries';

const DEFAULT_FILTERS: Filters = {
  // Without the robots that try the address of the relay, and the readings as the charts show them
  kinds: ['charge', 'command', 'link', 'setting', 'state'],
  onlyProblems: false,
  period: '7-days',
  search: '',
  sender: 'all',
};

const Charger: WindowComponent = ({ windowRef, ...injectedWindowProps }) => {
  const { error, lastMessageTime, now, records } = useLog();
  const { charges, entries, state } = useMemo(
    () => buildJournal(records ?? []),
    [records],
  );
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  /** The charges are built again with each new message. */
  const [chargeStart, setChargeStart] = useState<number>();
  const charge = charges.find(({ start }) => start === chargeStart);

  const keptEntries = filterEntries(entries, filters, charge, now);
  const counts: Partial<Record<Kind, number>> = {};

  for (const { kind } of keptEntries) {
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  const shownEntries = keptEntries.filter(({ kind }) =>
    filters.kinds.includes(kind),
  );

  return (
    <Window
      className={classes.window}
      minHeight={760}
      minWidth={1180}
      ref={windowRef}
      title="Charger"
      titleClassName={classes.titleBar}
      {...injectedWindowProps}
    >
      <div className={classes.charger}>
        {error && (
          <p className={classes.error} role="alert">
            <LevelIcon level="warning" /> {error}
          </p>
        )}
        {records ? (
          <div className={classes.columns}>
            <div className={classes.side}>
              <StatePanel
                lastMessageTime={lastMessageTime}
                now={now}
                state={state}
              />
              <ChargeList
                charges={charges}
                now={now}
                onSelect={(selected) => setChargeStart(selected?.start)}
                selectedCharge={charge}
              />
            </div>
            <div className={classes.main}>
              {charge && (
                <ChargeDetail
                  charge={charge}
                  key={charge.start}
                  now={now}
                  onClose={() => setChargeStart(undefined)}
                />
              )}
              <FilterBar
                counts={counts}
                filters={filters}
                hasCharge={charge !== undefined}
                onChange={(changes) => setFilters({ ...filters, ...changes })}
                onDownload={
                  shownEntries.length > 0
                    ? () =>
                        download(
                          'charger.jsonl',
                          new Blob([serialiseEntries(shownEntries)]),
                        )
                    : undefined
                }
              />
              {shownEntries.length > 0 ? (
                <Timeline entries={shownEntries} />
              ) : (
                <p className={classes.empty}>
                  Nothing matches. Try a longer period or fewer filters.
                </p>
              )}
            </div>
          </div>
        ) : (
          !error && <Spinner color="#0b4aa0" />
        )}
      </div>
    </Window>
  );
};

export default Charger;
