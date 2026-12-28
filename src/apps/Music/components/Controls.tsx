import { faPause } from '@fortawesome/free-solid-svg-icons/faPause';
import { faPlay } from '@fortawesome/free-solid-svg-icons/faPlay';
import { faStepBackward } from '@fortawesome/free-solid-svg-icons/faStepBackward';
import { faStepForward } from '@fortawesome/free-solid-svg-icons/faStepForward';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { use } from 'preact/compat';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

import { type Design } from '../interfaces/Design';
import { AudioContext } from './AudioProvider/AudioProvider';
import { Volume } from './Volume/Volume';

export type ControlsProps = Pick<Design, 'classes' | 'hasVolumeKnob'> & {
  active: boolean;
};

export const Controls: FunctionComponent<ControlsProps> = ({
  active,
  classes,
  hasVolumeKnob,
}) => {
  const { audioController, audioState } = use(AudioContext);

  useKeyMap(
    {
      ' ': ({ repeat, target }) => {
        // They use the key themselves, unlike the sliders
        if (
          (target as Element).matches('button, input:not([type=range]), select')
        ) {
          return false;
        }
        if (!repeat) {
          audioController?.togglePlay();
        }
      },
    },
    active,
  );

  if (audioController === undefined || audioState === undefined) {
    return null;
  }

  const { next, prev, togglePlay, toggleRandom, toggleRepeat } =
    audioController;
  const { currentMusic, paused, playlist, progress, random, repeat } =
    audioState;

  return (
    <div className={classes.controls}>
      <button
        aria-label="Previous"
        className={cn(classes.button, classes.previous)}
        disabled={currentMusic === undefined}
        onClick={prev}
        type="button"
      >
        <FontAwesomeIcon icon={faStepBackward} />
      </button>
      <button
        aria-label={paused ? 'Play' : 'Pause'}
        className={cn(classes.button, classes.play)}
        disabled={playlist.length === 0}
        onClick={togglePlay}
        style={{ '--progress': progress / 100 }}
        type="button"
      >
        <FontAwesomeIcon icon={paused ? faPlay : faPause} />
      </button>
      <button
        aria-label="Next"
        className={cn(classes.button, classes.next)}
        disabled={currentMusic === undefined}
        onClick={next}
        type="button"
      >
        <FontAwesomeIcon icon={faStepForward} />
      </button>
      <button
        aria-pressed={random}
        className={cn(classes.button, classes.shuffle)}
        onClick={toggleRandom}
        type="button"
      >
        Shuffle
      </button>
      <button
        aria-pressed={repeat}
        className={cn(classes.button, classes.repeat)}
        onClick={toggleRepeat}
        type="button"
      >
        Repeat
      </button>
      <Volume classes={classes} hasVolumeKnob={hasVolumeKnob} />
    </div>
  );
};
