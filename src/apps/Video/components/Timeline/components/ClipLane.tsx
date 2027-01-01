import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { edit, endEdit, seek, select } from '../../../store/filmActions';
import { useFilm, useVideoApp, useVideoState } from '../../../store/VideoApp';
import { changeClip, moveClip, trimClip } from '../../../utils/editFilm';
import { getPlaces, type Place } from '../../../utils/places';
import { keepFocus } from '../../ToolButton';
import { startDrag } from '../helpers/startDrag';
import classes from './ClipLane.module.css';
import { ClipPictures } from './ClipPictures';

export type LaneProps = {
  /** Keeps the scale while something is dragged. */
  onHold: (isHeld: boolean) => void;
  pixelsPerSecond: number;
};

/** In pixels, between two clips. */
const GAP = 2;

/** The clips, as wide as they are long. */
export const ClipLane: FunctionComponent<LaneProps & { height: number }> = ({
  height,
  onHold,
  pixelsPerSecond,
}) => {
  const app = useVideoApp();
  const laneRef = useRef<HTMLDivElement>(null);
  const clips = useFilm((film) => film.clips);
  const liftedId = useVideoState((state) => state.liftedId);
  const selection = useVideoState((state) => state.selection);
  const places = getPlaces(clips);
  const selected = places.find(
    ({ clip }) => selection?.kind === 'clip' && clip.id === selection.id,
  );

  function getPosition({ end, from }: Place) {
    return {
      left: from * pixelsPerSecond,
      width: Math.max((end - from) * pixelsPerSecond - GAP, GAP),
    };
  }

  /** Once the pointer is beyond the middle of the clip next to it. */
  function moveTo(id: number, clientX: number): void {
    const time =
      (clientX - laneRef.current!.getBoundingClientRect().left) /
      pixelsPerSecond;
    const currentPlaces = getPlaces(app.getState().history.present.clips);
    const index = currentPlaces.findIndex(({ clip }) => clip.id === id);
    const { end, from } = currentPlaces[index];
    const previous = currentPlaces.at(index - 1)!;
    const next = currentPlaces.at(index + 1);

    if (index > 0 && time < (previous.from + previous.end) / 2) {
      edit(app, (film) => moveClip(film, id, index - 1), 'move');
    } else if (next && time > from + (next.end - next.from + end - from) / 2) {
      edit(app, (film) => moveClip(film, id, index + 1), 'move');
    }
  }

  function startMoving(event: PointerEvent, id: number): void {
    startDrag(
      event,
      {
        onEnd: () => {
          app.setState({ liftedId: undefined });
          endEdit(app);
          onHold(false);
        },
        onLift: () => {
          app.setState({ liftedId: id, selection: { id, kind: 'clip' } });
          onHold(true);
        },
        onMove: (_, { clientX }) => moveTo(id, clientX),
        onTap: () => select(app, { id, kind: 'clip' }),
      },
      event.pointerType === 'touch',
    );
  }

  function startTrimming(event: PointerEvent, side: 'end' | 'start'): void {
    const { clip } = selected!;
    const duration = app.getState().media[clip.mediaId]?.duration ?? clip.end;

    event.stopPropagation();
    startDrag(event, {
      onEnd: () => {
        endEdit(app);
        onHold(false);
      },
      onLift: () => onHold(true),
      onMove: (distance) => {
        edit(
          app,
          (film) =>
            changeClip(
              film,
              clip.id,
              trimClip(clip, side, distance / pixelsPerSecond, duration),
            ),
          'trim',
        );
        const { end, from } = getPlaces(
          app.getState().history.present.clips,
        ).find((place) => place.clip.id === clip.id)!;

        // The picture of the end that moves
        seek(app, side === 'start' ? from + 0.01 : end - 0.03);
      },
    });
  }

  return (
    <div className={classes.clips} ref={laneRef} style={{ height }}>
      {/* Always in the same order, otherwise the one that moves would lose the pointer */}
      {places
        .toSorted((a, b) => a.clip.id - b.clip.id)
        .map((place) => {
          const { clip, fade } = place;

          return (
            <button
              aria-label={`Clip ${places.indexOf(place) + 1}`}
              aria-pressed={place === selected}
              className={cn(classes.clip, {
                [classes.lifted]: clip.id === liftedId,
              })}
              key={clip.id}
              onClick={({ detail }) => {
                // The pointer is followed from its press
                if (detail === 0) {
                  select(app, { id: clip.id, kind: 'clip' });
                }
              }}
              onContextMenu={(event) => event.preventDefault()}
              onMouseDown={keepFocus}
              onPointerDown={(event) => startMoving(event, clip.id)}
              style={{
                ...getPosition(place),
                maskImage:
                  fade > 0
                    ? `linear-gradient(90deg, rgb(0 0 0 / 15%), #000 ${fade * pixelsPerSecond}px)`
                    : undefined,
              }}
              type="button"
            >
              <ClipPictures
                clip={clip}
                height={height}
                pixelsPerSecond={pixelsPerSecond}
              />
              {clip.speed !== 1 && (
                <b className={classes.badge}>
                  {clip.speed === 0.5 ? '½' : clip.speed}×
                </b>
              )}
            </button>
          );
        })}
      {selected && liftedId === undefined && (
        <div
          aria-hidden="true"
          className={classes.selected}
          style={getPosition(selected)}
        >
          <i onPointerDown={(event) => startTrimming(event, 'start')} />
          <i onPointerDown={(event) => startTrimming(event, 'end')} />
        </div>
      )}
    </div>
  );
};
