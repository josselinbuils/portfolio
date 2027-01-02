import { useMemo, useState } from 'preact/hooks';

import { Spinner } from '@/platform/components/Spinner/Spinner';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { download } from '@/platform/utils/download';

import classes from './Charger.module.css';
import { ChargeScreen } from './components/ChargeScreen/ChargeScreen';
import { Dashboard } from './components/Dashboard/Dashboard';
import { Icon } from './components/Icon/Icon';
import { Log } from './components/Log/Log';
import { Navigation, type Screen } from './components/Navigation/Navigation';
import { Weeks } from './components/Weeks/Weeks';
import { useLog } from './hooks/useLog';
import { type Kind } from './interfaces';
import { buildJournal } from './utils/buildJournal';
import { describeNow } from './utils/describeNow';
import { filterEntries, type Filters } from './utils/filterEntries';
import { getChargeEnd } from './utils/getChargeEnd';
import { getDays, getPeriods } from './utils/getPeriods';
import { serialiseEntries } from './utils/serialiseEntries';

const BACK_LABELS: Record<Screen, string> = {
  dashboard: 'Back to the dashboard',
  log: 'Back to the log',
  weeks: 'Back to the two weeks',
};
const DAY_COUNT = 14;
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
  const journal = useMemo(() => buildJournal(records ?? []), [records]);
  const { entries, maxCurrent } = journal;
  const charges = useMemo(
    () =>
      journal.charges.map((charge) => ({ charge, end: getChargeEnd(charge) })),
    [journal],
  );
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [screen, setScreen] = useState<Screen>('dashboard');
  /** The charges are built again with each new message. */
  const [chargeStart, setChargeStart] = useState<number>();
  const charge = charges.find((other) => other.charge.start === chargeStart);

  const openScreen = (newScreen: Screen) => {
    setChargeStart(undefined);
    setScreen(newScreen);
  };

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
            <Icon name="warning" /> {error}
          </p>
        )}
        {records ? (
          <>
            {/* Each screen starts from its top */}
            <main
              className={classes.screen}
              key={`${screen} ${charge?.charge.start}`}
            >
              {charge ? (
                <ChargeScreen
                  backLabel={BACK_LABELS[screen]}
                  charge={charge}
                  charges={charges}
                  entries={entries}
                  now={now}
                  onBack={() => setChargeStart(undefined)}
                  onCompare={() => openScreen('weeks')}
                />
              ) : (
                renderScreen()
              )}
            </main>
            <Navigation currentScreen={screen} onChange={openScreen} />
          </>
        ) : (
          !error && <Spinner color="#1a5fb4" />
        )}
      </div>
    </Window>
  );

  function renderLog() {
    const keptEntries = filterEntries(entries, filters, now);
    const counts: Partial<Record<Kind, number>> = {};

    for (const { kind } of keptEntries) {
      counts[kind] = (counts[kind] ?? 0) + 1;
    }
    const shownEntries = keptEntries.filter(({ kind }) =>
      filters.kinds.includes(kind),
    );

    return (
      <Log
        charges={charges}
        counts={counts}
        entries={shownEntries}
        filters={filters}
        onChange={(changes) => setFilters({ ...filters, ...changes })}
        onDownload={() =>
          download('charger.jsonl', new Blob([serialiseEntries(shownEntries)]))
        }
      />
    );
  }

  function renderScreen() {
    switch (screen) {
      case 'dashboard':
        return (
          <Dashboard
            charges={charges}
            lastMessageTime={lastMessageTime}
            maxCurrent={maxCurrent}
            now={now}
            onSelect={setChargeStart}
            state={describeNow(journal, lastMessageTime, now)}
          />
        );
      case 'log':
        return renderLog();
      case 'weeks':
        return renderWeeks();
    }
  }

  function renderWeeks() {
    const logStart = entries.at(-1)?.time ?? now;
    const days = getDays(
      getPeriods(journal, lastMessageTime, now),
      logStart,
      now,
      DAY_COUNT,
    );
    return (
      <Weeks
        charges={charges}
        days={days}
        logStart={days.length < DAY_COUNT ? logStart : undefined}
        onSelect={setChargeStart}
      />
    );
  }
};

export default Charger;
