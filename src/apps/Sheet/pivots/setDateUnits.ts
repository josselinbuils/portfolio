import {
  type DateGroup,
  type DateUnit,
  type PivotDefinition,
  type PivotField,
} from '../types/PivotTable';
import { getTakenNames, getValueCaptions } from './captions';
import { GROUP_ZONES, type GroupZone } from './changeFields';
import { DATE_UNITS } from './dateGroups';
import { makeUnique } from './helpers/uniqueNames';

/**
 * Gathers the dates of a column, or no longer does without units. As in Excel, the finest unit takes
 * the place of the dates and each other one is a new field, which goes above it.
 */
export function setDateUnits(
  definition: PivotDefinition,
  column: string,
  units: readonly DateUnit[],
): PivotDefinition {
  const { dateGroups } = definition;
  const oldGroups = dateGroups.filter((group) => group.column === column);
  const newGroups = createGroups();
  const newNames = newGroups.map(({ name }) => name);
  /** From the largest unit, as the fields go in the table. */
  const names = [
    ...newNames.toReversed(),
    ...(newNames.includes(column) ? [] : [column]),
  ];
  const zones = {
    columns: definition.columns.flatMap(followField),
    filters: definition.filters.flatMap(followField),
    rows: definition.rows.flatMap(followField),
  };
  const zone = findZone(({ name }) => name === column) ?? findZone(isInColumn);

  if (zone) {
    const shownNames = Object.values(zones)
      .flat()
      .map(({ name }) => name);
    const newFields = (newNames.length > 0 ? newNames : [column])
      .filter((name) => !shownNames.includes(name))
      .map(createField);
    const isOther = ({ name }: PivotField): boolean => !names.includes(name);

    zones[zone] = zones[zone]
      .filter(isOther)
      .toSpliced(
        definition[zone].findIndex(isInColumn),
        0,
        ...[
          ...zones[zone].filter((field) => !isOther(field)),
          ...newFields,
        ].sort(
          (field, other) =>
            names.indexOf(field.name) - names.indexOf(other.name),
        ),
      );
  }

  return {
    ...definition,
    ...zones,
    dateGroups: [
      ...dateGroups.filter((group) => group.column !== column),
      ...newGroups,
    ],
  };

  /** What the dates themselves had is still for them, unless it was about their values. */
  function createField(name: string): PivotField {
    const { order, shown, ...dates } = GROUP_ZONES.flatMap(
      (key) => definition[key],
    ).find((field) => field.name === column) ?? { name };

    return name === column && getNewName(column) === undefined
      ? dates
      : { name };
  }

  function createGroups(): DateGroup[] {
    const takenNames = [
      ...getTakenNames(definition),
      ...getValueCaptions(definition),
    ];
    // The new versions of Excel keep the dates as a field, under all their groups
    const isReplacing =
      oldGroups.length === 0 || oldGroups.some(({ name }) => name === column);

    return (Object.keys(DATE_UNITS) as DateUnit[])
      .filter((unit) => units.includes(unit))
      .map((unit, index) => {
        const group = oldGroups.find((oldGroup) => oldGroup.unit === unit);

        return {
          ...group,
          column,
          name:
            isReplacing && index === 0
              ? column
              : group && group.name !== column
                ? group.name
                : makeUnique([DATE_UNITS[unit]], takenNames)[0],
          unit,
        };
      });
  }

  function findZone(
    isFound: (field: PivotField) => boolean,
  ): GroupZone | undefined {
    return GROUP_ZONES.find((name) => definition[name].some(isFound));
  }

  function followField(field: PivotField): PivotField[] {
    const name = isInColumn(field) ? getNewName(field.name) : field.name;

    return name === undefined ? [] : [{ ...field, name }];
  }

  /** Undefined for the fields that the table loses. */
  function getNewName(name: string): string | undefined {
    const unit = oldGroups.find((group) => group.name === name)?.unit;

    return unit
      ? newGroups.find((group) => group.unit === unit)?.name
      : newNames.includes(column)
        ? undefined
        : column;
  }

  function isInColumn({ name }: PivotField): boolean {
    return (
      name === column ||
      dateGroups.some((group) => group.name === name && group.column === column)
    );
  }
}
