import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { DISTANCE_LABELS } from '../../../constants';
import { cancelDraft } from '../../../store/actions';
import { type Measure, type MeasuredItem } from '../../../types/Measure';
import { formatMeasure } from '../../../utils/formatMeasure';
import fieldClasses from '../../Field.module.css';
import classes from '../FeaturePanel.module.css';
import { PanelTitle } from './PanelTitle';

const AXES = ['X', 'Y', 'Z'];

export type MeasurePanelProps = { items: MeasuredItem[]; result?: Measure };

export const MeasurePanel: FunctionComponent<MeasurePanelProps> = ({
  items,
  result,
}) => (
  <div
    aria-label="Measure"
    className={cn(classes.panel, classes.withLists)}
    role="group"
  >
    <PanelTitle icon="measure">Measure</PanelTitle>
    {result &&
      getRows(result).map(([label, value]) => (
        <p className={fieldClasses.field} key={label}>
          {label}
          <span>{value}</span>
        </p>
      ))}
    {items.length === 0 && (
      <p className={classes.note}>Nothing is selected yet.</p>
    )}
    <div className={classes.actions}>
      <button onClick={cancelDraft} type="button">
        Close
      </button>
    </div>
  </div>
);

/** Two planes or two lines also make the supplement of their angle. */
function formatAngle(angle: number): string {
  const text = formatMeasure(angle, '°');
  const supplement = formatMeasure(180 - angle, '°');

  return text === supplement || text === '0°'
    ? text
    : `${text} or ${supplement}`;
}

function getRows({
  angle,
  area,
  distances,
  length,
  position,
  radius,
  size,
  volume,
}: Measure): string[][] {
  return [
    ...distances.flatMap(({ from, kind, to, value }, index) => [
      [
        distances.length > 1 ? DISTANCE_LABELS[kind] : 'Distance',
        formatMeasure(value),
      ],
      ...(index === 0 && value > 0
        ? AXES.map((label, axis) => [
            `Along ${label}`,
            formatMeasure(Math.abs(to[axis] - from[axis])),
          ])
        : []),
    ]),
    ...(angle === undefined ? [] : [['Angle', formatAngle(angle)]]),
    ...(length === undefined ? [] : [['Length', formatMeasure(length)]]),
    ...(radius === undefined
      ? []
      : [
          ['Radius', formatMeasure(radius)],
          ['Diameter', formatMeasure(2 * radius)],
        ]),
    ...(size ?? []).map((value, axis) => [
      `Size ${AXES[axis]}`,
      formatMeasure(value),
    ]),
    ...(area === undefined ? [] : [['Area', formatMeasure(area, 'mm²')]]),
    ...(volume === undefined ? [] : [['Volume', formatMeasure(volume, 'mm³')]]),
    ...(position ?? []).map((value, axis) => [
      AXES[axis],
      formatMeasure(value),
    ]),
  ];
}
