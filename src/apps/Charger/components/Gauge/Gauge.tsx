import { type FunctionComponent } from 'preact';

import { formatMetric } from '../../utils/format';
import { MAX_POWER_W } from '../../utils/getChargePower';
import classes from './Gauge.module.css';

const CENTER_X = 125;
const CENTER_Y = 118;
const LABELS_KW = [0, 2, 4, 6];
const NOMINAL_VOLTAGE = 230;
const RADIUS = 105;
const START_ANGLE = 150;
const TOTAL_ANGLE = 240;

export type GaugeProps = {
  /** In A, when the charger told it. */
  maxCurrent?: number;
  /** In W. */
  power: number;
};

export const Gauge: FunctionComponent<GaugeProps> = ({ maxCurrent, power }) => {
  const maxPower = maxCurrent && maxCurrent * NOMINAL_VOLTAGE;

  return (
    <svg
      aria-label={`Power: ${formatMetric('power', power)}${maxPower ? `, with a limit of ${maxCurrent} A, about ${formatMetric('power', maxPower)}` : ''}`}
      className={classes.gauge}
      role="img"
      viewBox="0 0 250 196"
    >
      <path className={classes.track} d={getArc(MAX_POWER_W)} />
      {power > 0 && <path className={classes.power} d={getArc(power)} />}
      {maxPower && (
        <path
          className={classes.limit}
          d={`M${getPoint(maxPower, 94).join(' ')}L${getPoint(maxPower, 116).join(' ')}`}
        />
      )}
      {LABELS_KW.map((label) => {
        const [x, y] = getPoint(label * 1000, 78);
        return (
          <text className={classes.label} key={label} x={x} y={y + 4}>
            {label}
          </text>
        );
      })}
      <text className={classes.value} x={CENTER_X} y="130">
        {(power / 1000).toFixed(1)}
      </text>
      <text className={classes.unit} x={CENTER_X} y="154">
        kW
      </text>
      {maxPower && (
        <text className={classes.label} x={CENTER_X} y="188">
          Limit {maxCurrent} A
        </text>
      )}
    </svg>
  );
};

function getAngle(power: number): number {
  return START_ANGLE + TOTAL_ANGLE * Math.min(power / MAX_POWER_W, 1);
}

/** From 0 to a power. */
function getArc(power: number): string {
  const isLong = getAngle(power) - START_ANGLE > 180;
  return `M${getPoint(0, RADIUS).join(' ')}A${RADIUS} ${RADIUS} 0 ${isLong ? 1 : 0} 1 ${getPoint(power, RADIUS).join(' ')}`;
}

function getPoint(power: number, radius: number): [x: number, y: number] {
  const angle = (getAngle(power) * Math.PI) / 180;
  return [
    CENTER_X + radius * Math.cos(angle),
    CENTER_Y + radius * Math.sin(angle),
  ];
}
