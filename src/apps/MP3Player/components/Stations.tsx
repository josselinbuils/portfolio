import { type FunctionComponent } from 'preact';

import { type Design } from '../interfaces/Design';
import { type MusicList } from '../interfaces/MusicList';
import { musicLists } from '../musicLists';

export type StationsProps = Pick<Design, 'classes'> & {
  activeMusicList: MusicList;
  onSelect: (musicList: MusicList) => void;
};

export const Stations: FunctionComponent<StationsProps> = ({
  activeMusicList,
  classes,
  onSelect,
}) => (
  <nav aria-label="Stations" className={classes.stations}>
    {musicLists.map((musicList) => (
      <button
        aria-pressed={musicList === activeMusicList}
        className={classes.station}
        key={musicList.name}
        onClick={() => onSelect(musicList)}
        type="button"
      >
        {musicList.name}
      </button>
    ))}
  </nav>
);
