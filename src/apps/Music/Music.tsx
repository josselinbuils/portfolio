import cn from 'classnames';
import { useMemo, useState } from 'preact/hooks';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useStoredState } from '@/platform/hooks/useStoredState';

import { AudioProvider } from './components/AudioProvider/AudioProvider';
import { Controls } from './components/Controls';
import { Display } from './components/Display';
import { Playlist } from './components/Playlist';
import { Stations } from './components/Stations';
import { ThemePicker } from './components/ThemePicker';
import { type MusicList } from './interfaces/MusicList';
import baseClasses from './Music.module.css';
import { musicLists } from './musicLists';
import { findTheme } from './utils/findTheme';

const Music: WindowComponent = ({ windowRef, ...injectedWindowProps }) => {
  const [themeId, setThemeId] = useStoredState('mp3-player-theme');
  const { design, skin } = findTheme(themeId);
  const [search, setSearch] = useState('');
  const [station, setStation] = useState(musicLists[0]);
  const activeMusicList = useMemo<MusicList>(
    () => (search ? { jamendoTag: '', name: 'Results', search } : station),
    [search, station],
  );
  const { classes, hasVolumeKnob, minHeight, minWidth } = design;

  return (
    <Window
      className={cn(baseClasses.window, classes.window, classes[skin.id])}
      minHeight={minHeight}
      minWidth={minWidth}
      ref={windowRef}
      resizable
      title="Music"
      titleBarContent={
        <ThemePicker design={design} onChange={setThemeId} skin={skin} />
      }
      titleClassName={cn(baseClasses.titleBar, classes.titleBar)}
      {...injectedWindowProps}
    >
      <AudioProvider>
        <div className={cn(baseClasses.player, classes.player)}>
          <Display classes={classes} />
          <Controls
            active={injectedWindowProps.active}
            classes={classes}
            hasVolumeKnob={hasVolumeKnob}
          />
          <Stations
            activeMusicList={activeMusicList}
            classes={classes}
            onSelect={(newStation) => {
              setSearch('');
              setStation(newStation);
            }}
          />
          <Playlist
            classes={classes}
            musicList={activeMusicList}
            onSearch={setSearch}
          />
          <a
            className={classes.jamendoLink}
            href="https://www.jamendo.com"
            rel="noopener noreferrer"
            target="_blank"
          >
            Music from Jamendo
          </a>
        </div>
      </AudioProvider>
    </Window>
  );
};

export default Music;
