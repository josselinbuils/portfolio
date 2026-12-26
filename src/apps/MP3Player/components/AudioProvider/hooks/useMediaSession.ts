import { useEffect } from 'preact/hooks';

import { type AudioController, type AudioState } from '../AudioController';

/** Shows the current music on the lock screen, and obeys the media keys. */
export function useMediaSession(
  audioController: AudioController,
  { currentMusic, progress }: Partial<AudioState> = {},
): void {
  useEffect(() => {
    const { mediaSession } = navigator;
    const { next, prev, seekTo } = audioController;

    mediaSession.setActionHandler('nexttrack', next);
    mediaSession.setActionHandler('previoustrack', prev);
    mediaSession.setActionHandler('seekto', ({ seekTime = 0 }) =>
      seekTo(seekTime),
    );

    return () => {
      mediaSession.setActionHandler('nexttrack', null);
      mediaSession.setActionHandler('previoustrack', null);
      mediaSession.setActionHandler('seekto', null);
      mediaSession.metadata = null;
      mediaSession.setPositionState();
    };
  }, [audioController]);

  useEffect(() => {
    if (currentMusic) {
      navigator.mediaSession.metadata = new MediaMetadata({
        artist: currentMusic.artistName,
        artwork: [{ src: currentMusic.image }],
        title: currentMusic.name,
      });
    }
  }, [currentMusic]);

  // The progress tells when the position changes, and when it is known
  useEffect(() => {
    navigator.mediaSession.setPositionState(audioController.getPosition());
  }, [audioController, currentMusic, progress]);
}
