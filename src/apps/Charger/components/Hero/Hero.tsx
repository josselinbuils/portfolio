import { type FunctionComponent } from 'preact';

import { type CarMode, type Now } from '../../utils/describeNow';
import { formatDuration, formatMetric, keepTogether } from '../../utils/format';
import { getChargeEnergy } from '../../utils/getChargeEnergy';
import { getRange } from '../../utils/getRange';
import {
  type EndedCharge,
  getChargeDuration,
} from '../../utils/summariseCharges';
import { getLastReading } from '../../utils/voltage';
import { CarScene } from '../CarScene/CarScene';
import { Figure } from '../Figure/Figure';
import { Gauge } from '../Gauge/Gauge';
import { Lamps } from '../Lamps/Lamps';
import classes from './Hero.module.css';

const CAR_LABELS: Record<CarMode, string> = {
  charging: 'The Honda e is charging',
  cut: 'The charge of the Honda e cut out',
  offline: 'The Honda e, as it was last known',
  paused: 'The Honda e is plugged in, and takes no power',
  plugged: 'The Honda e is plugged in, and is not charging',
  ready: 'The Honda e is next to the charger, and is not plugged in',
};

const JUST_NOW_MS = 5000;

export type HeroProps = {
  lastCharge?: EndedCharge;
  lastMessageTime?: number;
  maxCurrent?: number;
  now: number;
  state: Now;
};

/** What happens now, at a glance. */
export const Hero: FunctionComponent<HeroProps> = ({
  lastCharge,
  lastMessageTime,
  maxCurrent,
  now,
  state: { isPlugged, isSilent, lamps, mode, text, title, tone },
}) => {
  const charge =
    !isSilent &&
    (mode === 'cut'
      ? lastCharge?.end.isCut
      : lastCharge?.charge.status === 'running')
      ? lastCharge
      : undefined;
  const power =
    charge && mode !== 'cut'
      ? getLastReading(charge.charge, 'power', now)?.value
      : undefined;

  return (
    <section className={classes.hero}>
      <div className={classes.top}>
        <div className={classes.state}>
          <h1 data-tone={tone}>{title}</h1>
          <p>{keepTogether(text)}</p>
          {!isSilent && lastMessageTime !== undefined && (
            <p className={classes.age}>
              Last message{' '}
              {now - lastMessageTime < JUST_NOW_MS
                ? 'just now'
                : `${formatDuration(now - lastMessageTime)} ago`}
            </p>
          )}
        </div>
        {power !== undefined && (
          <p className={classes.power}>
            {(power / 1000).toFixed(1)} <span>kW</span>
          </p>
        )}
        <div className={classes.car}>
          <CarScene
            isPlugged={isPlugged}
            label={CAR_LABELS[mode]}
            mode={mode}
          />
        </div>
        {power !== undefined && (
          <div className={classes.gauge}>
            <Gauge maxCurrent={maxCurrent} power={power} />
          </div>
        )}
      </div>
      <div className={classes.bottom}>
        {charge && <Figures charge={charge} now={now} />}
        <Lamps lamps={lamps} />
      </div>
    </section>
  );
};

const Figures: FunctionComponent<{ charge: EndedCharge; now: number }> = ({
  charge,
  now,
}) => {
  const energy = getChargeEnergy(charge.charge);
  const [, duration, durationUnit] =
    /^(.*) (\S+)$/.exec(formatDuration(getChargeDuration(charge, now))) ?? [];

  return (
    <div className={classes.figures}>
      {energy !== undefined && (
        <>
          <Figure
            label="added"
            unit="kWh"
            value={formatMetric('energy', energy).split(' ')[0]}
          />
          <Figure
            label="of range, about"
            unit="km"
            value={String(getRange(energy))}
          />
        </>
      )}
      <Figure
        label={charge.end.isCut ? 'before the cut' : 'so far'}
        unit={durationUnit}
        value={duration}
      />
    </div>
  );
};
