import { type FunctionComponent } from 'preact';

import { DATE_UNITS } from '../../../pivots/dateGroups';
import { type DateUnit } from '../../../types/PivotTable';
import classes from '../PivotPanel.module.css';

export type DateUnitsProps = {
  onChange: (units: readonly DateUnit[]) => void;
  /** The ones in the table. */
  units: readonly DateUnit[];
};

/** How the dates of a field are gathered, from the largest unit. */
export const DateUnits: FunctionComponent<DateUnitsProps> = ({
  onChange,
  units,
}) => (
  <div aria-label="Group by" className={classes.units} role="group">
    {(Object.keys(DATE_UNITS) as DateUnit[]).toReversed().map((unit) => (
      <button
        aria-pressed={units.includes(unit)}
        key={unit}
        onClick={() =>
          onChange(
            units.includes(unit)
              ? units.filter((other) => other !== unit)
              : [...units, unit],
          )
        }
        title={`Group by ${unit}`}
        type="button"
      >
        {DATE_UNITS[unit]}
      </button>
    ))}
  </div>
);
