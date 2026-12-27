import { faTrashAlt } from '@fortawesome/free-solid-svg-icons/faTrashAlt';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useReducer } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { MouseButton } from '@/platform/constants';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

import { type Measure } from '../../../interfaces/Measure';
import { type Viewport } from '../../../models/Viewport';
import { changePointSpace } from '../../../utils/changePointSpace';
import { startTool } from '../../../utils/startTool';
import { createEndTool } from '../../../utils/tools/startMeasure';
import { getLength, isOnSlice } from '../helpers/measures';
import classes from '../ReadingRoom.module.css';

// From the edges of the viewport to the end where the length is
const LENGTH_MARGIN = 55;

export type MeasuresProps = {
  active: boolean;
  viewport: Viewport;
};

/** The measures of the slice shown. */
export const Measures: FunctionComponent<MeasuresProps> = ({
  active,
  viewport,
}) => {
  const { dataset, height, width } = viewport;
  const { selectedMeasure } = dataset;
  const [, update] = useReducer((count: number) => count + 1, 0);

  useLayoutEffect(
    () => dataset.onMeasuresUpdate.subscribe(() => update(undefined)),
    [dataset],
  );

  const measures =
    height > 0 && width > 0
      ? dataset.measures.filter((measure) => isOnSlice(measure, viewport))
      : [];

  useKeyMap(
    { 'Backspace,Delete': () => dataset.removeSelectedMeasure() },
    active && measures.some((measure) => measure === selectedMeasure),
  );

  function renderMeasure(measure: Measure, index: number) {
    const isSelected = measure === selectedMeasure;
    const ends = measure.ends.map((end) =>
      changePointSpace(end, dataset, viewport),
    );
    const [[x1, y1], [x2, y2]] = ends;
    // Below the line
    const lengthPoint = ends
      .filter(([x, y]) => x >= 0 && x <= width && y >= 0 && y <= height)
      .sort((a, b) => b[1] - a[1])
      .at(0);

    return (
      <div
        className={cn(classes.handles, classes.measure, {
          [classes.selected]: isSelected,
        })}
        key={index}
        onPointerDown={(event) => {
          if (event.button === MouseButton.Left) {
            dataset.selectMeasure(measure);
            return;
          }
          // The other buttons act on the image behind
          event.currentTarget
            .parentElement!.querySelector('canvas')!
            .dispatchEvent(new PointerEvent('pointerdown', event));
        }}
      >
        <svg aria-hidden="true">
          <line x1={x1} x2={x2} y1={y1} y2={y2} />
          <line x1={x1} x2={x2} y1={y1} y2={y2} />
          <line className={classes.hitArea} x1={x1} x2={x2} y1={y1} y2={y2} />
        </svg>
        {ends.map(([x, y], endIndex) => (
          <span
            key={endIndex === 0 ? 'start' : 'end'}
            onPointerDown={(event) => {
              if (event.button === MouseButton.Left) {
                startTool(event, viewport, createEndTool(measure, endIndex));
              }
            }}
            style={{ left: `${x}px`, top: `${y}px` }}
          />
        ))}
        {lengthPoint && (
          <p
            style={{
              left: `${Math.min(Math.max(lengthPoint[0], LENGTH_MARGIN), width - LENGTH_MARGIN)}px`,
              top: `${Math.min(lengthPoint[1], height - LENGTH_MARGIN)}px`,
            }}
          >
            <button
              aria-pressed={isSelected}
              onClick={() => dataset.selectMeasure(measure)}
              type="button"
            >
              {getLength(measure, dataset)}
            </button>
            {isSelected && (
              <button
                aria-label="Remove the measure"
                onClick={() => dataset.removeSelectedMeasure()}
                type="button"
              >
                <FontAwesomeIcon icon={faTrashAlt} />
              </button>
            )}
          </p>
        )}
      </div>
    );
  }

  return <>{measures.map(renderMeasure)}</>;
};
