import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { LabelledButton } from '@/platform/components/LabelledButton';

import { type Charge, type Metric } from '../../interfaces';
import { describeState, describeStop } from '../../utils/descriptions';
import {
  formatDuration,
  formatHour,
  formatMetric,
  formatShortDay,
  formatTime,
} from '../../utils/format';
import { getChargeEnergy } from '../../utils/getChargeEnergy';
import { LevelIcon } from '../LevelIcon/LevelIcon';
import { MetricChart } from '../MetricChart/MetricChart';
import classes from './ChargeDetail.module.css';

const CHARTS: { label: string; metric: Metric }[] = [
  { label: 'Power (kW)', metric: 'power' },
  { label: 'Current (A)', metric: 'current' },
  { label: 'Voltage (V)', metric: 'voltage' },
];

export type ChargeDetailProps = {
  charge: Charge;
  now: number;
  onClose: () => void;
};

export const ChargeDetail: FunctionComponent<ChargeDetailProps> = ({
  charge,
  now,
  onClose,
}) => {
  const [hoveredTime, setHoveredTime] = useState<number>();
  const { end = now, readings, start, states } = charge;
  const energy = getChargeEnergy(charge);
  const charts = CHARTS.filter(({ metric }) =>
    readings.some(({ [metric]: value }) => value !== undefined),
  );

  return (
    <section className={classes.detail}>
      <header>
        <h3>
          {formatShortDay(start)}, {formatHour(start)} to{' '}
          {charge.end === undefined ? 'now' : formatHour(end)}
        </h3>
        <span>
          {formatDuration(end - start)}
          {energy !== undefined && `, ${formatMetric('energy', energy)}`}
        </span>
        <LabelledButton icon={faXmark} label="Close" onClick={onClose} />
      </header>
      <End charge={charge} />
      {states.length > 0 && (
        <ol aria-label="States">
          {states.map(({ error, name, time }) => {
            const { label, level } = describeState(name);
            return (
              <li key={time}>
                {formatTime(time)}{' '}
                <LevelIcon level={error ? 'critical' : level} />{' '}
                <strong>{label}</strong>
                {error && ` (${error})`}
              </li>
            );
          })}
        </ol>
      )}
      {charts.length > 0 ? (
        <div className={classes.charts}>
          {charts.map(({ label, metric }) => (
            <MetricChart
              end={end}
              hoveredTime={hoveredTime}
              key={metric}
              label={label}
              metric={metric}
              onHover={setHoveredTime}
              readings={readings}
              start={start}
            />
          ))}
        </div>
      ) : (
        <p>The charger sent no reading during this charge.</p>
      )}
    </section>
  );
};

const End: FunctionComponent<{ charge: Charge }> = ({
  charge: { reason, status },
}) => {
  if (status === 'running') {
    return null;
  }
  const { label, level, meaning } =
    status === 'stopped'
      ? describeStop(reason)
      : {
          label: 'End never told',
          level: 'warning' as const,
          meaning:
            'The charger went on without saying that the charge was over, as it does when it restarts or loses the network.',
        };

  return (
    <p>
      <LevelIcon level={level} /> <strong>{label}.</strong> {meaning}
    </p>
  );
};
