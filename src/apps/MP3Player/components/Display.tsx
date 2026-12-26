import { faMusic } from '@fortawesome/free-solid-svg-icons/faMusic';
import { faPause } from '@fortawesome/free-solid-svg-icons/faPause';
import { faPlay } from '@fortawesome/free-solid-svg-icons/faPlay';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { use } from 'preact/compat';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { getKeyFromEvent } from '@/platform/utils/keys';

import { type Design } from '../interfaces/Design';
import { AudioContext } from './AudioProvider/AudioProvider';
import { Visualizer } from './Visualizer/Visualizer';

const SEEK_STEPS_S: Record<string, number> = {
  ArrowDown: -5,
  ArrowLeft: -5,
  ArrowRight: 5,
  ArrowUp: 5,
};

export type DisplayProps = Pick<Design, 'classes'>;

export const Display: FunctionComponent<DisplayProps> = ({ classes }) => {
  const { audioController, audioState } = use(AudioContext);

  if (audioController === undefined || audioState === undefined) {
    return null;
  }

  const { currentMusic, currentTime, message, paused, progress, sampleRateHz } =
    audioState;
  const artist = message ?? currentMusic?.artistName ?? 'Powered by Jamendo';
  const name = currentMusic?.name ?? 'Royalty-free radio';

  return (
    <section
      aria-label="Now playing"
      className={cn(classes.display, { [classes.playing]: !paused })}
    >
      <div
        className={classes.cover}
        style={{
          backgroundImage: currentMusic?.image && `url(${currentMusic.image})`,
        }}
      >
        {!currentMusic?.image && <FontAwesomeIcon icon={faMusic} />}
      </div>
      <div className={classes.clock}>
        <FontAwesomeIcon icon={paused ? faPause : faPlay} />
        <time>{currentTime}</time>
      </div>
      <div className={classes.info}>
        <p data-text={`${artist} - ${name}`}>
          <span className={classes.name}>{name}</span>
          <span className={classes.artist}>{artist}</span>
        </p>
      </div>
      <p className={classes.indicators}>
        <b>{currentMusic?.bitrateKbps ?? '--'}</b>
        <span>kbps</span>
        <b>{Math.round(sampleRateHz / 1000)}</b>
        <span>kHz</span>
        <span>stereo</span>
      </p>
      <Visualizer
        classes={classes}
        getProgress={audioController.getProgress}
        paused={paused}
        peaks={currentMusic?.waveform.peaks}
        progress={progress}
      />
      <div className={classes.seekBar} style={{ '--progress': progress / 100 }}>
        <input
          aria-label="Seek"
          aria-valuetext={
            currentMusic && `${currentTime} of ${currentMusic.duration}`
          }
          disabled={currentMusic === undefined}
          max={100}
          min={0}
          onInput={({ currentTarget }) =>
            audioController.setCurrentTime(currentTarget.valueAsNumber / 100)
          }
          onKeyDown={(event) => {
            const key = getKeyFromEvent(event);

            if (key in SEEK_STEPS_S) {
              event.preventDefault();
              audioController.seekBy(SEEK_STEPS_S[key]);
            }
          }}
          step={0.1}
          type="range"
          value={progress}
        />
      </div>
    </section>
  );
};
