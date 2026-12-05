import { type FunctionComponent } from 'preact';
import { use } from 'preact/compat';
import { useRef } from 'preact/hooks';

import { createDragAndDropHandler } from '@/platform/utils/createDragAndDropHandler';

import { AudioContext } from '../AudioProvider/AudioProvider';
import { ProgressBar } from './ProgressBar';
import classes from './SeekBar.module.css';

export const SeekBar: FunctionComponent = () => {
  const { audioController, audioState } = use(AudioContext);
  const progressBarRef = useRef<HTMLDivElement>(null);

  if (audioController === undefined || audioState === undefined) {
    return null;
  }

  const { setCurrentTime } = audioController;
  const { currentMusic, progress } = audioState;

  function onSeekStart(
    downEvent: PointerEvent,
  ): ((moveEvent: PointerEvent) => void) | void {
    if (progressBarRef.current === null || currentMusic === undefined) {
      return;
    }

    const progressBarWidth = progressBarRef.current.clientWidth;
    const dx = downEvent.offsetX - downEvent.clientX;

    setCurrentTime((downEvent as MouseEvent).offsetX / progressBarWidth);

    return (moveEvent: PointerEvent) =>
      setCurrentTime((moveEvent.clientX + dx) / progressBarWidth);
  }

  return (
    <div className={classes.seekBar}>
      <ProgressBar
        onSeekStart={(downEvent) => {
          // Created on demand as onSeekStart reads a ref, which cannot be
          // done during render
          createDragAndDropHandler(onSeekStart)(downEvent);
        }}
        progress={progress}
        ref={progressBarRef}
      />
    </div>
  );
};
