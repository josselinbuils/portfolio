import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { useElementSize } from '@/platform/hooks/useElementSize';

import { type Charge } from '../../interfaces';
import { CHART_MARGIN } from '../../utils/chartFrame';
import { describeState, LEVEL_TONES } from '../../utils/descriptions';
import { formatTime } from '../../utils/format';
import classes from './StateBand.module.css';

/** About the width of a letter. */
const LETTER_PX = 8;
const PADDING_PX = 12;

export type StateBandProps = { charge: Charge; end: number; start: number };

/** States of the charger during a charge, above the charts and on the same time axis. */
export const StateBand: FunctionComponent<StateBandProps> = ({
  charge: { end: chargeEnd = Infinity, states },
  end,
  start,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [width] = useElementSize(ref);
  const plotWidth = Math.max(width - CHART_MARGIN.left - CHART_MARGIN.right, 0);
  const spans = states.flatMap(({ error, name, time }, index) => {
    const isCharging = name === 'Charging';
    const spanStart = Math.max(time, start);
    const spanEnd = Math.min(
      states.at(index + 1)?.time ?? (isCharging ? chargeEnd : end),
      end,
    );
    const { label, level } = describeState(name);

    return spanEnd > spanStart
      ? [
          {
            label: name === 'Preparing' ? 'Wait' : label,
            left: ((spanStart - start) / (end - start)) * plotWidth,
            time,
            title: `${label}, from ${formatTime(time)}`,
            tone: error
              ? 'bad'
              : isCharging
                ? 'good'
                : (LEVEL_TONES[level] ?? 'muted'),
            width: ((spanEnd - spanStart) / (end - start)) * plotWidth,
          },
        ]
      : [];
  });

  return (
    <div
      className={classes.band}
      ref={ref}
      style={{
        paddingLeft: CHART_MARGIN.left,
        paddingRight: CHART_MARGIN.right,
      }}
    >
      <ol>
        {spans.map(({ label, left, time, title, tone, width: spanWidth }) => (
          <li
            aria-label={title}
            data-tone={tone}
            key={time}
            style={{ left, width: spanWidth }}
            title={title}
          >
            {label.length * LETTER_PX + PADDING_PX <= spanWidth && label}
          </li>
        ))}
      </ol>
    </div>
  );
};
