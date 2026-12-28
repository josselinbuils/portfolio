import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { updateDraft } from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import {
  type FeatureOf,
  type Hole,
  type Point2,
  type SketchSize,
} from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import {
  getFacePlane,
  getHoleLines,
  getHolePosition,
  setHoleDistance,
} from '../../../utils/holes';
import { add, planeToWorld } from '../../../utils/plane';
import { type Scene3D } from '../helpers/Scene3D';
import { formatNumber } from '../helpers/sketchShapes';
import { useCameraMoves } from '../hooks/useCameraMoves';
import { type HoleEditor } from '../hooks/useHoleEditor';
import { DistanceArrow } from './DistanceArrow';
import classes from './HoleOverlay.module.css';
import { SizeField } from './SizeField';
import sketchClasses from './SketchOverlay.module.css';

/** Of the line of a size, below which its value goes beyond the edge. */
const LINE_LENGTH_MIN_PX = 60;
const LABEL_DISTANCE_PX = 28;

export type HoleOverlayProps = {
  editor: HoleEditor;
  feature: FeatureOf<'hole'>;
  /** Whether a click would make a hole. */
  isPending: boolean;
  scene: Scene3D;
};

type PlacedHole = { hole: Hole; plane: Plane; position: Point2 };

/** Centers of the holes, to drag to move them, and the distances of the selected one. */
export const HoleOverlay: FunctionComponent<HoleOverlayProps> = ({
  editor: { bodies, context, dragHole, pendingHole },
  feature,
  isPending,
  scene,
}) => {
  const { editedSize, selectedHoleIndex } = useCADStore();
  const isFirstMoveRef = useRef(true);

  useCameraMoves(scene);

  const locate = (hole: Hole): PlacedHole | undefined => {
    const body = bodies.find(({ id }) => id === hole.face.bodyId);
    const plane = body && getFacePlane(hole.face, body);

    return (
      plane && { hole, plane, position: getHolePosition(hole, plane, context) }
    );
  };
  const holes = feature.holes.map(locate);
  const pending = isPending && pendingHole && locate(pendingHole);
  const selected = holes[selectedHoleIndex ?? -1];
  const sizes = selected ? getSizes(selected) : [];

  function changeDistance(index: number, distance: number): void {
    const { hole, plane } = selected!;

    useCADStore.setState({ editedSize: undefined });
    updateDraft({
      ...feature,
      holes: feature.holes.with(
        selectedHoleIndex!,
        setHoleDistance(hole, index, distance, plane, context),
      ),
    });
  }

  function getSizes({ hole, plane, position }: PlacedHole) {
    const lines = getHoleLines(hole, plane, context) ?? [];
    const start = scene.project(plane, position);

    return lines.map(({ normal }, index) => {
      const { distance } = hole.sizes![index];
      const end = scene.project(plane, move(position, normal, -distance));
      const length = getLength(start, end);
      // From the hole to the edge, or away from what the hole is on
      const target =
        length > 0 ? end : scene.project(plane, move(position, normal, 1));
      const ratio =
        (length < LINE_LENGTH_MIN_PX
          ? length + LABEL_DISTANCE_PX
          : length / 2) / (getLength(start, target) || 1);
      const label = start.map(
        (value, axis) => value + ratio * (target[axis] - value),
      );
      const size: SketchSize = {
        entities: [],
        measure: 'distance',
        offset: [0, 0],
        type: 'size',
        value: Math.abs(distance),
      };

      return {
        end,
        size,
        start,
        style: {
          transform: `translate(${label[0]}px, ${label[1]}px) translate(-50%, -50%)`,
        },
      };
    });
  }

  return (
    <>
      <svg aria-hidden="true" className={sketchClasses.drawing}>
        {sizes
          .filter(({ size }) => size.value > 0)
          .map(({ end, start }) => (
            <g key={end.join()}>
              <path
                className={sketchClasses.measure}
                d={`M${start.join()}L${end.join()}`}
              />
              <circle
                className={sketchClasses.selected}
                cx={end[0]}
                cy={end[1]}
                r={3}
              />
            </g>
          ))}
      </svg>
      {selected && !feature.throughAll && (
        <DistanceArrow
          axis={{
            normal: add([0, 0, 0], selected.plane.normal, -1),
            origin: planeToWorld(selected.plane, selected.position),
          }}
          distance={feature.depth}
          label="Depth"
          onChange={(depth, isFirst) => {
            if (depth > 0) {
              updateDraft({ ...feature, depth }, !isFirst);
            }
          }}
          scene={scene}
        />
      )}
      {holes.map(
        (item, index) =>
          item && (
            <button
              aria-label={`Hole ${index + 1}`}
              aria-pressed={index === selectedHoleIndex}
              className={classes.hole}
              // oxlint-disable-next-line react/no-array-index-key -- the holes have no identity
              key={index}
              onClick={() => selectHole(index)}
              // Enter then confirms the holes
              onMouseDown={(event) => event.preventDefault()}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                isFirstMoveRef.current = true;
                selectHole(index);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  dragHole(event, index, isFirstMoveRef.current);
                  isFirstMoveRef.current = false;
                }
              }}
              style={getStyle(scene, item)}
              title="Drag to move it (Del to remove it)"
              type="button"
            />
          ),
      )}
      {pending && (
        <span
          className={cn(classes.hole, classes.pending)}
          style={getStyle(scene, pending)}
        />
      )}
      {sizes.map(({ size, style }, index) =>
        editedSize?.index === index ? (
          <SizeField
            // oxlint-disable-next-line react/no-array-index-key -- there are always two of them
            key={`edited-${index}`}
            onChange={(value) => changeDistance(index, value)}
            size={size}
            style={style}
          />
        ) : (
          <button
            className={sketchClasses.value}
            // oxlint-disable-next-line react/no-array-index-key -- there are always two of them
            key={index}
            onClick={() =>
              useCADStore.setState({ editedSize: { index, size } })
            }
            style={style}
            title="Change the distance"
            type="button"
          >
            {formatNumber(size.value)}
          </button>
        ),
      )}
    </>
  );
};

function getLength([startX, startY]: Point2, [endX, endY]: Point2): number {
  return Math.hypot(endX - startX, endY - startY);
}

function getStyle(scene: Scene3D, { plane, position }: PlacedHole) {
  const [x, y] = scene.project(plane, position);

  return { transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` };
}

function move([x, y]: Point2, [dx, dy]: Point2, distance: number): Point2 {
  return [x + distance * dx, y + distance * dy];
}

/** Leaves the field being typed in, so that the keys are for the hole. */
function selectHole(selectedHoleIndex: number): void {
  if (document.activeElement instanceof HTMLInputElement) {
    document.activeElement.blur();
  }
  useCADStore.setState({ editedSize: undefined, selectedHoleIndex });
}
