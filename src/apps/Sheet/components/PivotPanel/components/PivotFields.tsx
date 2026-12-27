import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';

import { followPointer } from '@/apps/shared/utils/followPointer';
import { Select } from '@/platform/components/Select/Select';

import { type KnownPivot } from '../../../pivots/areas';
import {
  CALCULATIONS,
  getFieldCaption,
  getValueCaptions,
} from '../../../pivots/captions';
import {
  addField,
  type FieldPlace,
  moveField,
  type PivotZone,
  removeField,
  setCalculation,
} from '../../../pivots/changeFields';
import { getShownKeys } from '../../../pivots/helpers/items';
import { type OpenedSource, openSource } from '../../../pivots/openSource';
import { getValue } from '../../../store/calculator';
import { changePivot } from '../../../store/pivotActions';
import { useSheetStore } from '../../../store/useSheetStore';
import {
  type PivotCalculation,
  type PivotDefinition,
} from '../../../types/PivotTable';
import { findDropPlace } from '../helpers/findDropPlace';
import { getNextPlace, ZONES } from '../helpers/getNextPlace';
import classes from '../PivotPanel.module.css';
import { AddButton } from './AddButton';
import { FieldItem } from './FieldItem';
import { FieldValues } from './FieldValues';
import { SourceField } from './SourceField';

export type PivotFieldsProps = { pivot: KnownPivot };

const CALCULATION_OPTIONS = Object.entries(CALCULATIONS).map(
  ([value, label]) => ({ label, value }),
);
/** Distance from the edges of the panel where a drag scrolls it. */
const EDGE = 30;
const SCROLL_STEP = 6;
const TITLES: Record<PivotZone, string> = {
  columns: 'Columns',
  filters: 'Filters',
  rows: 'Rows',
  values: 'Values',
};

/** Source of a pivot table, and what is done with each of its columns. */
export const PivotFields: FunctionComponent<PivotFieldsProps> = ({ pivot }) => {
  const { definition } = pivot;
  const workbook = useSheetStore((state) => state.history.present.workbook);
  const [drag, setDrag] = useState<{ from: FieldPlace; to: FieldPlace }>();
  /** Field whose values are listed. */
  const [openName, setOpenName] = useState<string>();
  const containerRef = useRef<HTMLDivElement>(null);
  /** What receives the keyboard once the table has changed. */
  const focusedPlaceRef = useRef<FieldPlace>(undefined);
  const valueCaptions = getValueCaptions(definition);

  const { error, source } = useMemo((): {
    error?: string;
    source?: OpenedSource;
  } => {
    try {
      return { source: openSource(workbook, definition.source, getValue) };
    } catch (caughtError) {
      return { error: (caughtError as Error).message };
    }
  }, [definition.source, workbook]);

  useLayoutEffect(() => {
    const place = focusedPlaceRef.current;

    if (place) {
      const zone = containerRef.current?.querySelector(
        `[data-zone="${place.zone}"]`,
      );

      // The button that adds a field, once there is no field left
      (zone?.querySelectorAll('li')[place.index] ?? zone)
        ?.querySelector('button')
        ?.focus();
      focusedPlaceRef.current = undefined;
    }
  });

  function change(newDefinition: PivotDefinition) {
    changePivot(pivot, newDefinition);
  }

  function move(from: FieldPlace, to: FieldPlace) {
    if (source) {
      change(moveField(definition, from, to, source));
    }
  }

  function startDrag(event: PointerEvent, from: FieldPlace) {
    const panel = containerRef.current?.closest('aside');
    let to = from;

    if (event.button !== 0 || !panel) {
      return;
    }
    setDrag({ from, to });
    followPointer(
      event,
      ({ clientY }) => {
        const { bottom, top } = panel.getBoundingClientRect();
        const step =
          clientY < top + EDGE ? -1 : clientY > bottom - EDGE ? 1 : 0;

        panel.scrollBy(0, step * SCROLL_STEP);
        to = findDropPlace(panel, clientY);
        setDrag({ from, to });

        return step !== 0;
      },
      () => {
        const isSamePlace =
          to.zone === from.zone &&
          (to.index === from.index || to.index === from.index + 1);

        setDrag(undefined);

        if (!isSamePlace) {
          move(from, to);
        }
      },
    );
  }

  function renderItem(place: FieldPlace) {
    const { index, zone } = place;
    const isValue = zone === 'values';
    const field = definition[zone][index];
    const column = source?.readColumn(field.name);
    const name = isValue ? field.name : getFieldCaption(field);
    const isOpen = !isValue && openName === field.name;

    return (
      <FieldItem
        control={
          isValue && (
            <Select
              className={classes.calculation}
              label={`Calculation of ${name}`}
              onChange={(calculation) => {
                if (source) {
                  change(
                    setCalculation(
                      definition,
                      index,
                      calculation as PivotCalculation,
                      source,
                    ),
                  );
                }
              }}
              options={CALCULATION_OPTIONS}
              value={definition.values[index].calculation}
            />
          )
        }
        isFiltered={
          !isValue &&
          column !== undefined &&
          getShownKeys(field, column.items) !== undefined
        }
        isMoving={drag?.from.zone === zone && drag.from.index === index}
        isOpen={isOpen}
        isTarget={drag?.to.zone === zone && drag.to.index === index}
        key={isValue ? valueCaptions[index] : field.name}
        name={name}
        onDrag={(event) => startDrag(event, place)}
        onMove={(step) => {
          const to = getNextPlace(definition, place, step);

          if (to) {
            // A place further down is the one before the field that follows it
            const isAfter = to.zone === zone && step > 0;
            focusedPlaceRef.current = to;
            move(place, isAfter ? { index: to.index + 1, zone } : to);
          }
        }}
        onRemove={() => {
          focusedPlaceRef.current = { index: Math.max(index - 1, 0), zone };
          change(removeField(definition, place));
        }}
        onToggle={
          isValue
            ? undefined
            : () => setOpenName(isOpen ? undefined : field.name)
        }
      >
        {zone !== 'values' && isOpen && column && (
          <FieldValues
            blankCaption={definition.captions.blank}
            column={column}
            field={field}
            hasOrder={zone !== 'filters'}
            onChange={(newField) =>
              change({
                ...definition,
                [zone]: definition[zone].with(index, newField),
              })
            }
          />
        )}
      </FieldItem>
    );
  }

  return (
    <div className={classes.fields} ref={containerRef}>
      <SourceField pivot={pivot} />
      {(error ?? pivot.isOutdated) && (
        <p className={classes.note} role="status">
          {error ?? 'This table does not show the last changes of its source.'}
        </p>
      )}
      {ZONES.map((zone) => (
        <section aria-label={TITLES[zone]} data-zone={zone} key={zone}>
          <h4>{TITLES[zone]}</h4>
          <AddButton
            label={`Add to ${TITLES[zone].toLowerCase()}`}
            names={(source?.names ?? []).filter(
              (name) =>
                zone === 'values' ||
                !definition[zone].some((field) => field.name === name),
            )}
            onAdd={(name) => {
              if (source) {
                const index = definition[zone].length;
                change(addField(definition, { index, zone }, source, { name }));
                focusedPlaceRef.current = { index, zone };

                if (zone === 'filters') {
                  setOpenName(name);
                }
              }
            }}
          />
          <ul
            data-target={
              drag?.to.zone === zone &&
              drag.to.index === definition[zone].length
            }
          >
            {definition[zone].map((_, index) => renderItem({ index, zone }))}
          </ul>
        </section>
      ))}
    </div>
  );
};
