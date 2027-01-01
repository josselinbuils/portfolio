import {
  faBackwardStep,
  faForwardStep,
  faPause,
  faPlay,
  faVolumeHigh,
  faVolumeXmark,
} from '@fortawesome/free-solid-svg-icons';
import { type FunctionComponent } from 'preact';

import { LabelledButton } from '@/platform/components/LabelledButton';

import { goToClip, togglePlaying } from '../../store/filmActions';
import { useFilm, useVideoApp, useVideoState } from '../../store/VideoApp';
import { formatTime } from '../../utils/formatTime';
import { getFilmLength } from '../../utils/places';
import { keepFocus, ToolButton } from '../ToolButton';
import classes from './Transport.module.css';

export const ClipButton: FunctionComponent<{ direction: -1 | 1 }> = ({
  direction,
}) => {
  const app = useVideoApp();

  return (
    <ToolButton
      icon={direction === 1 ? faForwardStep : faBackwardStep}
      label={direction === 1 ? 'Next' : 'Back'}
      onClick={() => goToClip(app, direction)}
      title={direction === 1 ? 'Next clip' : 'Previous clip'}
    />
  );
};

export const PlayButton: FunctionComponent = () => {
  const app = useVideoApp();
  const isPlaying = useVideoState((state) => state.isPlaying);

  return (
    <LabelledButton
      className={classes.play}
      icon={isPlaying ? faPause : faPlay}
      label={isPlaying ? 'Pause' : 'Play'}
      onClick={() => togglePlaying(app)}
      onMouseDown={keepFocus}
      title={isPlaying ? 'Pause (space)' : 'Play (space)'}
    />
  );
};

export const SoundButton: FunctionComponent = () => {
  const app = useVideoApp();
  const isMuted = useVideoState((state) => state.isMuted);

  return (
    <ToolButton
      icon={isMuted ? faVolumeXmark : faVolumeHigh}
      isPressed={isMuted}
      label={isMuted ? 'Muted' : 'Sound'}
      onClick={() => app.setState({ isMuted: !isMuted })}
      title="Turn the sound on or off here. The film keeps it."
    />
  );
};

export const Times: FunctionComponent = () => {
  const duration = useFilm(getFilmLength);
  const time = useVideoState((state) => formatTime(state.time));

  return (
    <div className={classes.times}>
      <b>{time}</b>
      <span>of {formatTime(duration)}</span>
    </div>
  );
};
