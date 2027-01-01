import { useEffect, useState } from 'preact/hooks';
import { useStore } from 'zustand/react';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { MOBILE_BREAKPOINT_PX } from '@/platform/constants';
import { useFileDrop } from '@/platform/hooks/useFileDrop';
import { useMediaQuery } from '@/platform/hooks/useMediaQuery';
import { getDroppedHandles } from '@/platform/utils/getDroppedHandle';

import { AboutDialog } from './components/AboutDialog/AboutDialog';
import { Editor } from './components/Editor/Editor';
import { StartScreen } from './components/StartScreen/StartScreen';
import { useShortcuts } from './hooks/useShortcuts';
import { addFiles, findFiles, keepFilm } from './store/fileActions';
import { pause } from './store/filmActions';
import { createVideoApp, VideoAppContext } from './store/VideoApp';
import classes from './Video.module.css';

const Video: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [app] = useState(createVideoApp);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const isPhone = useMediaQuery(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`);
  const isSaving = useStore(
    app.store,
    ({ exporting }) => exporting?.status === 'saving',
  );
  const name = useStore(app.store, ({ history }) => history.present.name);
  const status = useStore(app.store, (state) => state.status);
  const { coverProps, dropProps, isDraggingFiles } = useFileDrop(
    (files, event) => {
      windowRef.current?.focus();

      void getDroppedHandles(event).then((handles) => {
        const picked = files.map((file, index) => ({
          file,
          handle: handles.at(index),
        }));

        return app.getState().missingFiles.length > 0
          ? findFiles(app, picked)
          : addFiles(app, picked);
      });
    },
  );

  useEffect(() => {
    const stopKeeping = keepFilm(app);

    return () => {
      stopKeeping();
      app.close();
    };
  }, [app]);

  useEffect(() => {
    if (isSaving) {
      const askFirst = (event: BeforeUnloadEvent) => event.preventDefault();

      window.addEventListener('beforeunload', askFirst);
      return () => window.removeEventListener('beforeunload', askFirst);
    }
  }, [isSaving]);

  // The pictures would stop, but not the sound
  useEffect(() => {
    const pauseIfHidden = () => {
      if (document.hidden) {
        pause(app);
      }
    };
    document.addEventListener('visibilitychange', pauseIfHidden);

    return () =>
      document.removeEventListener('visibilitychange', pauseIfHidden);
  }, [app]);

  useShortcuts(app, active);

  return (
    <VideoAppContext value={app}>
      <Window
        active={active}
        className={classes.window}
        minHeight={792}
        minWidth={1206}
        ref={windowRef}
        title={status === 'open' ? name.trim() || 'Untitled' : 'Video'}
        titleClassName={classes.titleBar}
        {...injectedWindowProps}
      >
        <div className={classes.video} {...dropProps}>
          {status === 'open' ? (
            <>
              <Editor
                isPhone={isPhone}
                onMoveStart={(event) => windowRef.current?.startMove(event)}
              />
              {isDraggingFiles && (
                <div className={classes.dropZone} {...coverProps}>
                  Drop them to add them to the film
                </div>
              )}
            </>
          ) : (
            <StartScreen
              coverProps={coverProps}
              isDraggingFiles={isDraggingFiles}
              isPhone={isPhone}
              onAbout={() => setIsAboutOpen(true)}
            />
          )}
          {isAboutOpen && <AboutDialog onClose={() => setIsAboutOpen(false)} />}
        </div>
      </Window>
    </VideoAppContext>
  );
};

export default Video;
