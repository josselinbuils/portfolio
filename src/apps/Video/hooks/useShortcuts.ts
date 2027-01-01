import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { isTyping } from '@/platform/utils/isTyping';

import {
  addText,
  deleteSelected,
  goToClip,
  moveInHistory,
  pause,
  seek,
  select,
  split,
  togglePlaying,
} from '../store/filmActions';
import { type VideoApp } from '../store/VideoApp';

/** In seconds. */
const STEP = 1 / 30;

export function useShortcuts(app: VideoApp, active: boolean): void {
  /** Out of the fields, while the film is edited. */
  function onFilm(action: () => void) {
    return (event: KeyboardEvent) => {
      const { exporting, status } = app.getState();

      if (isTyping(event) || exporting || status !== 'open') {
        return false;
      }
      action();
    };
  }

  function move(step: number) {
    return (event: KeyboardEvent) =>
      (event.target as HTMLInputElement).type !== 'range' &&
      onFilm(() => {
        pause(app);
        seek(app, app.getState().time + step);
      })(event);
  }

  useKeyMap(
    {
      ' ': (event) =>
        // The button that has the focus is pressed instead
        !(event.target as HTMLElement).closest('button') &&
        onFilm(() => togglePlaying(app))(event),
      ArrowLeft: move(-STEP),
      ArrowRight: move(STEP),
      'Backspace,Delete': onFilm(() => deleteSelected(app)),
      'CtrlCmd+Y,CtrlCmd+Shift+Z': onFilm(() => moveInHistory(app, 'redo')),
      'CtrlCmd+Z': onFilm(() => moveInHistory(app, 'undo')),
      End: move(Infinity),
      Escape: onFilm(() => select(app, undefined)),
      Home: move(-Infinity),
      S: onFilm(() => split(app)),
      'Shift+ArrowLeft': onFilm(() => goToClip(app, -1)),
      'Shift+ArrowRight': onFilm(() => goToClip(app, 1)),
      T: onFilm(() => addText(app)),
    },
    active,
  );
}
