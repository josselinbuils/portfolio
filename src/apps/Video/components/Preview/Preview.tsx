import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

import { followPointer } from '@/apps/shared/utils/followPointer';
import { useElementSize } from '@/platform/hooks/useElementSize';

import {
  editSelected,
  endEdit,
  select,
  togglePlaying,
} from '../../store/filmActions';
import { useFilm, useVideoApp, useVideoState } from '../../store/VideoApp';
import { getFrameSize, moveFraming } from '../../utils/frame';
import { findTextAt } from '../../utils/paintFilm';
import { getPlaces, getPlacesAt } from '../../utils/places';
import classes from './Preview.module.css';

/** In pixels, before a press becomes a move. */
const MOVE_MIN = 5;
/** In pixels. Beyond, the browser would have too much to draw while it plays. */
const SIDE_MAX = 1920;
const TEXT_MARGIN = 0.05;

/** The film, where the texts and the picture of the clip selected can be dragged. */
export const Preview: FunctionComponent = () => {
  const app = useVideoApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const ratio = useFilm((film) => film.ratio);
  const isMovable = useVideoState(
    ({ selection }) => selection !== undefined && selection.kind !== 'music',
  );
  const [screenWidth, screenHeight] = useElementSize(screenRef);
  const frame = getFrameSize(ratio, 1080);
  const scale = Math.min(
    screenWidth / frame.width,
    screenHeight / frame.height,
  );
  const height = Math.round(frame.height * scale);
  const width = Math.round(frame.width * scale);
  const density = Math.min(
    devicePixelRatio,
    SIDE_MAX / Math.max(height, width, 1),
  );

  useEffect(() => app.player.attach(canvasRef.current!), [app]);

  // It is empty once its size changes
  useLayoutEffect(() => app.player.update(), [app, density, height, width]);

  function startMoving(downEvent: PointerEvent): void {
    const canvas = downEvent.currentTarget as HTMLCanvasElement;
    const box = canvas.getBoundingClientRect();
    const { history, media: medias, selection, time } = app.getState();
    const { present: film } = history;
    const text = findTextAt(canvas.getContext('2d')!, film, time, {
      x: (downEvent.clientX - box.x) / box.width,
      y: (downEvent.clientY - box.y) / box.height,
    });
    const clip = getPlacesAt(getPlaces(film.clips), time).find(
      (place) => selection?.kind === 'clip' && place.clip.id === selection.id,
    )?.clip;
    const media = clip && medias[clip.mediaId];
    let hasMoved = false;

    if (text) {
      select(app, { id: text.id, kind: 'text' });
    }

    followPointer(
      downEvent,
      ({ clientX, clientY }) => {
        const delta = {
          x: (clientX - downEvent.clientX) / box.width,
          y: (clientY - downEvent.clientY) / box.height,
        };
        hasMoved ||=
          Math.hypot(
            clientX - downEvent.clientX,
            clientY - downEvent.clientY,
          ) >= MOVE_MIN;

        if (!hasMoved) {
          return;
        }
        if (text) {
          editSelected(
            app,
            {
              x: keepInside(text.x + delta.x),
              y: keepInside(text.y + delta.y),
            },
            'place',
          );
        } else if (media) {
          editSelected(app, moveFraming(clip, media, frame, delta), 'place');
        }
      },
      () => {
        endEdit(app);

        if (!hasMoved && !text) {
          togglePlaying(app);
        }
      },
    );
  }

  return (
    <div
      className={cn(classes.screen, { [classes.upright]: ratio !== '16:9' })}
      onPointerDown={({ currentTarget, target }) => {
        if (target === currentTarget) {
          select(app, undefined);
        }
      }}
      ref={screenRef}
    >
      <canvas
        aria-label="Film"
        className={cn(classes.picture, { [classes.movable]: isMovable })}
        height={Math.round(height * density)}
        onPointerDown={startMoving}
        ref={canvasRef}
        role="img"
        style={{ height, width }}
        width={Math.round(width * density)}
      />
    </div>
  );
};

function keepInside(part: number): number {
  return Math.min(Math.max(part, TEXT_MARGIN), 1 - TEXT_MARGIN);
}
