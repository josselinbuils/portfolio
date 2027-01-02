import { faChargingStation } from '@fortawesome/free-solid-svg-icons/faChargingStation';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type ChargerState } from '../../interfaces';
import { describeState } from '../../utils/descriptions';
import { formatDuration, formatHour, formatShortDay } from '../../utils/format';
import { LevelIcon } from '../LevelIcon/LevelIcon';
import classes from './StatePanel.module.css';

/** The charger sends a heartbeat every minute. */
const SILENCE_MIN_MS = 3 * 60 * 1000;

export type StatePanelProps = {
  lastMessageTime?: number;
  now: number;
  state?: ChargerState;
};

/** Like the signs of the charging stations. */
export const StatePanel: FunctionComponent<StatePanelProps> = ({
  lastMessageTime,
  now,
  state,
}) => {
  const silenceMs =
    lastMessageTime === undefined ? Infinity : now - lastMessageTime;
  const isSilent = silenceMs > SILENCE_MIN_MS;
  const { label, level, meaning } = state
    ? describeState(state.name)
    : { label: 'Unknown state', level: 'info' as const, meaning: '' };

  return (
    <section aria-label="Charger" className={classes.sign}>
      <div className={classes.pictogram}>
        <FontAwesomeIcon icon={faChargingStation} />
      </div>
      <div className={classes.state}>
        <h3>
          {label} <LevelIcon level={state?.error ? 'critical' : level} />
        </h3>
        <p>{state?.error ? `Error: ${state.error}` : meaning}</p>
      </div>
      <p className={classes.contact}>
        {state &&
          `Since ${formatShortDay(state.time)}, ${formatHour(state.time)}. `}
        {lastMessageTime === undefined
          ? 'No message received yet.'
          : isSilent
            ? `No message for ${formatDuration(silenceMs)}.`
            : `Last message ${formatDuration(silenceMs)} ago.`}{' '}
        {isSilent && <LevelIcon level="warning" />}
      </p>
    </section>
  );
};
