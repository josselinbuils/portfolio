import { type FunctionComponent } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

import {
  type Charge,
  type Entry,
  type Kind,
  type Metric,
} from '../../interfaces';
import { type CarMode } from '../../utils/describeNow';
import { LEVEL_TONES } from '../../utils/descriptions';
import {
  formatHour,
  formatMetric,
  formatShortDay,
  formatTime,
  keepTogether,
} from '../../utils/format';
import { getChargeEnergy } from '../../utils/getChargeEnergy';
import { groupEntries } from '../../utils/groupEntries';
import {
  type EndedCharge,
  getChargeTitle,
  getEndTone,
} from '../../utils/summariseCharges';
import { describeVoltage } from '../../utils/voltage';
import { CarScene } from '../CarScene/CarScene';
import { Icon } from '../Icon/Icon';
import { MetricChart } from '../MetricChart/MetricChart';
import { Pill } from '../Pill/Pill';
import { StateBand } from '../StateBand/StateBand';
import classes from './ChargeScreen.module.css';

const CHARTS: { label: string; metric: Metric }[] = [
  { label: 'Voltage (V)', metric: 'voltage' },
  { label: 'Power (kW)', metric: 'power' },
  { label: 'Current (A)', metric: 'current' },
];
/** The charts show the readings, and anyone can try the address of the relay. */
const HIDDEN_KINDS = new Set<Kind>(['reading', 'visit']);
/** Time shown before the charge and after it. */
const MARGIN_MAX_MS = 5 * 60 * 1000;
const OTHER_CUT_COUNT = 2;

export type ChargeScreenProps = {
  /** What it goes back to. */
  backLabel: string;
  charge: EndedCharge;
  charges: EndedCharge[];
  entries: Entry[];
  now: number;
  onBack: () => void;
  onCompare: () => void;
};

export const ChargeScreen: FunctionComponent<ChargeScreenProps> = ({
  backLabel,
  charge: endedCharge,
  charges,
  entries,
  now,
  onBack,
  onCompare,
}) => {
  const [hoveredTime, setHoveredTime] = useState<number>();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { charge, end } = endedCharge;
  const { readings, states } = charge;
  const energy = getChargeEnergy(charge);
  const voltage = end.isCut ? describeVoltage(charge, end.time) : undefined;
  const tone = getEndTone(endedCharge);
  const [chartStart, chartEnd] = getChartSpan(charge, now);
  const charts = CHARTS.filter(({ metric }) =>
    readings.some(({ [metric]: value }) => value !== undefined),
  );
  const otherCuts = charges.filter(
    (other) => other.end.isCut && other.charge !== charge,
  );
  const rows = useMemo(
    () =>
      groupEntries(
        entries.filter(({ kind }) => !HIDDEN_KINDS.has(kind)),
        charges.map((other) => other.charge),
      ).flatMap((group) => (group.charge === charge ? group.rows : [])),
    [charge, charges, entries],
  );

  // What had the focus is no longer there
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <>
      <section className={classes.header}>
        <div className={classes.back}>
          <Pill aria-label={backLabel} icon="back" onClick={onBack} />
        </div>
        <div className={classes.text}>
          <h1 ref={titleRef} tabIndex={-1}>
            {getChargeTitle(endedCharge, now)}
          </h1>
          <div className={classes.cause} data-tone={tone}>
            <Icon name={end.cause?.isVoltage ? 'voltage' : 'charger'} />
            <p>
              <strong>
                {end.isCut ? (end.cause?.label ?? 'Cause unknown') : end.label}.
              </strong>{' '}
              {keepTogether(
                [
                  end.meaning,
                  voltage,
                  energy !== undefined &&
                    `${formatMetric('energy', energy)} added.`,
                ]
                  .filter(Boolean)
                  .join(' '),
              )}
            </p>
          </div>
        </div>
        <div className={classes.car}>
          <CarScene
            isPlugged={end.isCut || charge.status === 'running'}
            label={end.label}
            mode={getCarMode(endedCharge)}
          />
        </div>
      </section>
      <div className={classes.columns}>
        <section aria-label="Charts" className={classes.charts}>
          {states.length > 0 && (
            <StateBand charge={charge} end={chartEnd} start={chartStart} />
          )}
          {charts.length > 0 ? (
            charts.map(({ label, metric }) => (
              <MetricChart
                cutTime={end.isCut ? end.time : undefined}
                end={chartEnd}
                hoveredTime={hoveredTime}
                key={metric}
                label={label}
                metric={metric}
                onHover={setHoveredTime}
                readings={readings}
                start={chartStart}
              />
            ))
          ) : (
            <p className={classes.empty}>
              The charger sent no readings during this charge, so its voltage
              and its power are unknown.
            </p>
          )}
        </section>
        <section className={classes.side}>
          <h2>What the charger said</h2>
          <ol>
            {rows.map(([{ detail, id, level, time, title }, ...others]) => (
              <li key={id}>
                <time dateTime={new Date(time).toISOString()}>
                  {formatTime(time)}
                </time>
                <div>
                  <strong data-tone={LEVEL_TONES[level]}>{title}</strong>
                  {others.length > 0 && ` ${others.length + 1} times`}
                  {detail && <p>{detail}</p>}
                </div>
              </li>
            ))}
          </ol>
          {end.isCut && otherCuts.length > 0 && (
            <p>
              It also happened{' '}
              {otherCuts
                .slice(0, OTHER_CUT_COUNT)
                .map(({ charge: { start }, end: { time = start } }) => {
                  return `on ${formatShortDay(time)} at ${formatHour(time)}`;
                })
                .join(' and ')}
              {otherCuts.length > OTHER_CUT_COUNT &&
                `, and ${otherCuts.length - OTHER_CUT_COUNT} more times`}
              .
            </p>
          )}
          {end.isCut && (
            <Pill icon="weeks" onClick={onCompare}>
              Compare the two weeks
            </Pill>
          )}
        </section>
      </div>
    </>
  );
};

function getCarMode({ charge, end }: EndedCharge): CarMode {
  if (end.isCut) {
    return 'cut';
  }
  return charge.status !== 'running'
    ? 'ready'
    : end.label === 'Charging now'
      ? 'charging'
      : 'paused';
}

/** With a part of the wait before the charge, and of what follows it. */
function getChartSpan(
  { end, start, states }: Charge,
  now: number,
): [start: number, end: number] {
  const margin = Math.min(((end ?? now) - start) / 10, MARGIN_MAX_MS);
  const firstTime = states.at(0)?.time ?? start;

  return [
    Math.min(Math.max(firstTime, start - margin), start),
    end === undefined
      ? Math.max(now, start + 1)
      : Math.min(end + margin, Math.max(now, end + 1)),
  ];
}
