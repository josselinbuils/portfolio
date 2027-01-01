import { type FunctionComponent } from 'preact';

import { edit, endEdit, select } from '../../../store/filmActions';
import { useFilm, useVideoApp, useVideoState } from '../../../store/VideoApp';
import { type FilmText } from '../../../types/Film';
import { changeText, TEXT_LENGTH_MIN } from '../../../utils/editFilm';
import { getFilmLength } from '../../../utils/places';
import { keepFocus } from '../../ToolButton';
import { startDrag } from '../helpers/startDrag';
import { type LaneProps } from './ClipLane';
import classes from './TextLane.module.css';

/** The texts, above the pictures they are on. */
export const TextLane: FunctionComponent<LaneProps> = ({
  onHold,
  pixelsPerSecond,
}) => {
  const app = useVideoApp();
  const duration = useFilm(getFilmLength);
  const texts = useFilm((film) => film.texts);
  const selection = useVideoState((state) => state.selection);

  function startMoving(event: PointerEvent, text: FilmText): void {
    const isSelected = selection?.kind === 'text' && selection.id === text.id;

    drag(
      event,
      text,
      (delta) => ({
        at: Math.max(Math.min(text.at + delta, duration - text.length), 0),
      }),
      // A finger scrolls the film from the others
      event.pointerType === 'touch' && !isSelected,
    );
  }

  function startStretching(event: PointerEvent, text: FilmText): void {
    event.stopPropagation();
    drag(event, text, (delta) => ({
      length: Math.max(
        Math.min(text.length + delta, duration - text.at),
        TEXT_LENGTH_MIN,
      ),
    }));
  }

  function drag(
    event: PointerEvent,
    { id }: FilmText,
    getChange: (delta: number) => Partial<FilmText>,
    hasToHold = false,
  ): void {
    startDrag(
      event,
      {
        onEnd: () => {
          endEdit(app);
          onHold(false);
        },
        onLift: () => {
          app.setState({ selection: { id, kind: 'text' } });
          onHold(true);
        },
        onMove: (distance) =>
          edit(
            app,
            (film) =>
              changeText(film, id, getChange(distance / pixelsPerSecond)),
            'place',
          ),
        onTap: () => select(app, { id, kind: 'text' }),
      },
      hasToHold,
    );
  }

  return (
    <div className={classes.texts}>
      {texts
        .filter(({ at }) => at < duration)
        .map((text) => (
          <div
            className={classes.text}
            key={text.id}
            style={{
              left: text.at * pixelsPerSecond,
              width:
                Math.min(text.length, duration - text.at) * pixelsPerSecond - 2,
            }}
          >
            <button
              aria-pressed={
                selection?.kind === 'text' && selection.id === text.id
              }
              onClick={({ detail }) => {
                // The pointer is followed from its press
                if (detail === 0) {
                  select(app, { id: text.id, kind: 'text' });
                }
              }}
              onContextMenu={(event) => event.preventDefault()}
              onMouseDown={keepFocus}
              onPointerDown={(event) => startMoving(event, text)}
              type="button"
            >
              {text.text.trim() || 'Empty text'}
            </button>
            <i
              aria-hidden="true"
              onPointerDown={(event) => startStretching(event, text)}
            />
          </div>
        ))}
    </div>
  );
};
