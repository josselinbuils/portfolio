import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { use } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';

import { Spinner } from '@/platform/components/Spinner/Spinner';
import { cancelable } from '@/platform/utils/cancelable';

import { type Design } from '../interfaces/Design';
import { type Music } from '../interfaces/Music';
import { type MusicList } from '../interfaces/MusicList';
import baseClasses from '../MP3Player.module.css';
import { loadMusics } from '../utils/loadMusics';
import { AudioContext } from './AudioProvider/AudioProvider';

const ORDERS = [
  { name: 'all', value: 'popularity_total' },
  { name: 'month', value: 'popularity_month' },
  { name: 'week', value: 'popularity_week' },
];

export type PlaylistProps = Pick<Design, 'classes'> & {
  musicList: MusicList;
};

export const Playlist: FunctionComponent<PlaylistProps> = ({
  classes,
  musicList,
}) => {
  const { audioController, audioState } = use(AudioContext);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [musics, setMusics] = useState<Music[]>([]);
  const [jamendoOrder, setJamendoOrder] = useState(ORDERS[0].value);
  const [loading, setLoading] = useState(false);
  const currentMusic = audioState?.currentMusic;

  useEffect(() => {
    setFailed(false);
    setLoading(true);
    setMusics([]);

    const [tracksPromise, cancelTracksPromise] = cancelable(
      loadMusics(musicList.jamendoTag, jamendoOrder),
    );
    void tracksPromise
      .then(setMusics)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));

    return cancelTracksPromise;
  }, [attempt, musicList.jamendoTag, jamendoOrder]);

  // Lets the play button start the displayed list
  useEffect(() => {
    if (currentMusic === undefined) {
      audioController?.setPlaylist(musics);
    }
  }, [audioController, currentMusic, musics]);

  if (audioController === undefined) {
    return null;
  }

  const { playMusic, setPlaylist } = audioController;

  function play(music: Music): void {
    setPlaylist(musics);
    playMusic(music);
  }

  return (
    <section aria-label="Playlist" className={classes.playlist}>
      {loading && <Spinner color="currentColor" />}
      <h3 className={classes.listName}>
        <span>{musicList.name}</span>
      </h3>
      <div aria-label="Ranking" className={classes.orders} role="group">
        {ORDERS.map(({ name, value }) => (
          <button
            aria-pressed={value === jamendoOrder}
            className={classes.order}
            key={value}
            onClick={() => setJamendoOrder(value)}
            type="button"
          >
            {name}
          </button>
        ))}
      </div>
      <ol className={classes.musics}>
        {failed && (
          <li className={baseClasses.failure}>
            <span role="alert">This list cannot be loaded.</span>
            <button
              className={cn(classes.button, classes.retry)}
              onClick={() => setAttempt(attempt + 1)}
              type="button"
            >
              Retry
            </button>
          </li>
        )}
        {musics.map((music) => (
          <li key={music.id}>
            <button
              aria-current={music.id === currentMusic?.id}
              className={classes.music}
              onClick={() => play(music)}
              type="button"
            >
              <span
                className={classes.cover}
                style={{ backgroundImage: `url(${music.image})` }}
              />
              <span className={classes.name}>{music.name}</span>
              <span className={classes.artist}>{music.artistName}</span>
              <span className={classes.duration}>{music.duration}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
};
