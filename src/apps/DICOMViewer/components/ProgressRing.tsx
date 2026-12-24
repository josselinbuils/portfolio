import { type FunctionComponent } from 'preact';

import classes from './ProgressRing.module.css';

export type ProgressRingProps = {
  className?: string;
  progress: number;
};

const COLOR = 'currentColor';
const RADIUS = 50;
const THICKNESS = 4;

export const ProgressRing: FunctionComponent<ProgressRingProps> = ({
  className,
  progress,
}) => {
  const diameter = RADIUS * 2;
  const normalizedRadius = RADIUS - THICKNESS * 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const offset = circumference * (1 - progress);

  return (
    <svg className={className} height={diameter} width={diameter}>
      <circle
        className={classes.progressRing}
        cx={RADIUS}
        cy={RADIUS}
        fill="transparent"
        r={normalizedRadius}
        stroke={COLOR}
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={offset}
        strokeWidth={THICKNESS}
      />
      <circle
        className={classes.backgroundRing}
        cx={RADIUS}
        cy={RADIUS}
        fill="transparent"
        r={normalizedRadius}
        stroke={COLOR}
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={0}
        strokeWidth={THICKNESS}
      />
      <text
        dominantBaseline="middle"
        fill={COLOR}
        lengthAdjust="spacingAndGlyphs"
        textAnchor="middle"
        textLength={RADIUS}
        x="50%"
        y="50%"
      >
        {Math.round(progress * 100)}%
      </text>
    </svg>
  );
};
