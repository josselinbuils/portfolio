import { type FunctionComponent } from 'preact';
import { use } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';

import { Spinner } from '@/platform/components/Spinner/Spinner';
import { cancelable } from '@/platform/utils/cancelable';

import { type Design } from '../interfaces/Design';
import { type Music } from '../interfaces/Music';
import { type MusicList } from '../interfaces/MusicList';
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
  const [musics, setMusics] = useState<Music[]>([]);
  const [jamendoOrder, setJamendoOrder] = useState(ORDERS[0].value);
  const [loading, setLoading] = useState(false);
  const currentMusic = audioState?.currentMusic;

  useEffect(() => {
    setLoading(true);
    setMusics([]);

    const [tracksPromise, cancelTracksPromise] = cancelable(
      loadMusics(musicList.jamendoTag, jamendoOrder),
    );
    void tracksPromise.then(setMusics).finally(() => setLoading(false));

    return cancelTracksPromise;
  }, [musicList.jamendoTag, jamendoOrder]);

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

  async function play(music: Music): Promise<void> {
    setPlaylist(musics);
    return playMusic(music);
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
