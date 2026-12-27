import { type FunctionComponent } from 'preact';

import { type KnownPivot } from '../../../pivots/areas';
import { getUsualCaption } from '../../../pivots/captions';
import { type FieldPlace, replaceField } from '../../../pivots/changeFields';
import { getGroupRefusal, hasOnlyDates } from '../../../pivots/dateGroups';
import { type SourceColumn } from '../../../pivots/openSource';
import { setDateUnits } from '../../../pivots/setDateUnits';
import { showError } from '../../../store/documentActions';
import { changePivot, rename } from '../../../store/pivotActions';
import { type PivotField } from '../../../types/PivotTable';
import classes from '../PivotPanel.module.css';
import { CheckOption } from './CheckOption';
import { DateUnits } from './DateUnits';
import { FieldValues } from './FieldValues';
import { TextSetting } from './TextSetting';

export type FieldSettingsProps = {
  column: SourceColumn;
  pivot: KnownPivot;
  place: FieldPlace;
};

/** What is set for a field of the table, under it. */
export const FieldSettings: FunctionComponent<FieldSettingsProps> = ({
  column,
  pivot,
  place,
}) => {
  const { index, zone } = place;
  const { definition } = pivot;
  const { captions, columns, dateGroups, filters, rows } = definition;
  const field: PivotField = definition[zone][index];
  const dates = column.group?.dates ?? column;

  function changeField(newField: PivotField) {
    changePivot(pivot, replaceField(definition, place, newField));
  }

  return (
    <div className={classes.details}>
      <TextSetting
        label="Name"
        onChange={(text) => rename(pivot, place, text)}
        placeholder={getUsualCaption(field)}
        value={field.caption ?? ''}
      />
      {zone !== 'values' && (
        <>
          {dates.isDate && (
            <DateUnits
              onChange={(units) => {
                if (hasOnlyDates(dates)) {
                  changePivot(
                    pivot,
                    setDateUnits(definition, dates.name, units),
                  );
                } else {
                  showError(getGroupRefusal(dates.name));
                }
              }}
              units={dateGroups
                .filter(
                  (group) =>
                    group.column === dates.name &&
                    [...columns, ...filters, ...rows].some(
                      ({ name }) => name === group.name,
                    ),
                )
                .map(({ unit }) => unit)}
            />
          )}
          {zone !== 'filters' && index < definition[zone].length - 1 && (
            <CheckOption
              isChecked={!field.hasNoSubtotals}
              label="Subtotals"
              onToggle={() =>
                changeField({
                  ...field,
                  hasNoSubtotals: !field.hasNoSubtotals,
                })
              }
            />
          )}
          <FieldValues
            blankCaption={captions.blank}
            column={column}
            field={field}
            hasOrder={zone !== 'filters'}
            onChange={changeField}
          />
        </>
      )}
    </div>
  );
};
