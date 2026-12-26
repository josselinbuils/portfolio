import { faVolumeHigh } from '@fortawesome/free-solid-svg-icons/faVolumeHigh';
import { faVolumeLow } from '@fortawesome/free-solid-svg-icons/faVolumeLow';
import { faVolumeXmark } from '@fortawesome/free-solid-svg-icons/faVolumeXmark';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { use } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useStoredState } from '@/platform/hooks/useStoredState';

import { type Design } from '../interfaces/Design';
import baseClasses from '../MP3Player.module.css';
import { AudioContext } from './AudioProvider/AudioProvider';

export type VolumeProps = Pick<Design, 'classes'>;

export const Volume: FunctionComponent<VolumeProps> = ({ classes }) => {
  const { audioController } = use(AudioContext);
  const [settable, setSettable] = useState(true);
  const [muted, setMuted] = useStoredState('mp3-player-muted');
  const [volume, setVolume] = useStoredState('mp3-player-volume');
  const level = muted === 'true' ? 0 : Number(volume ?? 100);

  // iOS leaves the volume to the buttons of the device: it reads 1 again, at
  // once or in the next task
  useEffect(() => {
    const audio = new Audio();
    audio.volume = 0.5;
    const timeoutId = setTimeout(() => setSettable(audio.volume === 0.5));

    return () => clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    audioController?.setVolume(level / 100);
  }, [audioController, level]);

  // Zero only mutes, so that there is always a volume to go back to
  function changeLevel(newLevel: number): void {
    if (newLevel > 0) {
      setVolume(String(newLevel));
    }
    setMuted(String(newLevel === 0));
  }

  if (!settable) {
    return null;
  }

  return (
    <div className={cn(baseClasses.volume, classes.volume)}>
      <button
        aria-label="Mute"
        aria-pressed={level === 0}
        className={cn(classes.button, classes.mute)}
        onClick={() => setMuted(String(level > 0))}
        type="button"
      >
        <FontAwesomeIcon
          icon={
            level === 0
              ? faVolumeXmark
              : level < 50
                ? faVolumeLow
                : faVolumeHigh
          }
        />
      </button>
      <div className={classes.level} style={{ '--progress': level / 100 }}>
        <input
          aria-label="Volume"
          aria-valuetext={`${level}%`}
          max={100}
          min={0}
          onInput={({ currentTarget }) =>
            changeLevel(currentTarget.valueAsNumber)
          }
          step={5}
          type="range"
          value={level}
        />
      </div>
    </div>
  );
};
