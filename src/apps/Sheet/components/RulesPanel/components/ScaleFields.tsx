import { type FunctionComponent } from 'preact';

import { type ScalePoint } from '../../../types/ConditionalFormat';
import panelClasses from '../../SidePanel/SidePanel.module.css';
import { type Draft, MIDDLE_POINT } from '../helpers/drafts';
import classes from '../RulesPanel.module.css';

export type ScaleFieldsProps = {
  draft: Draft;
  onChange: (part: Partial<Draft>) => void;
};

/** Colors that follow the values. */
export const ScaleFields: FunctionComponent<ScaleFieldsProps> = ({
  draft: { color, hidesValue, kind, points },
  onChange,
}) =>
  kind === 'dataBar' ? (
    <div className={panelClasses.field}>
      <span>Color</span>
      <div className={classes.details}>
        <input
          aria-label="Color"
          onInput={({ currentTarget }) =>
            onChange({ color: currentTarget.value })
          }
          type="color"
          value={color}
        />
        <label>
          <input
            checked={!hidesValue}
            onChange={({ currentTarget }) =>
              onChange({ hidesValue: !currentTarget.checked })
            }
            type="checkbox"
          />
          Show the values
        </label>
      </div>
    </div>
  ) : (
    <div className={panelClasses.field}>
      <span>Colors</span>
      <div className={classes.details}>
        {points.map((point, index) => (
          <input
            aria-label={getPointName(point)}
            key={getPointName(point)}
            onInput={({ currentTarget }) =>
              onChange({
                points: points.with(index, {
                  ...point,
                  color: currentTarget.value,
                }),
              })
            }
            title={getPointName(point)}
            type="color"
            value={point.color}
          />
        ))}
        <label>
          <input
            checked={points.length > 2}
            onChange={({ currentTarget }) =>
              onChange({
                points: currentTarget.checked
                  ? points.toSpliced(1, 0, MIDDLE_POINT)
                  : points.filter(
                      (_point, index) =>
                        index === 0 || index === points.length - 1,
                    ),
              })
            }
            type="checkbox"
          />
          Middle
        </label>
      </div>
    </div>
  );

function getPointName({ formula, type, value = 0 }: ScalePoint): string {
  switch (type) {
    case 'max':
      return 'Highest value';
    case 'min':
      return 'Lowest value';
    case 'number':
      return formula === undefined ? String(value) : `=${formula}`;
    case 'percent':
      return `${value}% of the way`;
    case 'percentile':
      return value === 50 ? 'Middle value' : `Above ${value}% of the values`;
  }
}
