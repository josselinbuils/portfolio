import { type Media, type MediaId } from '../../types/Media';

/** An element of the browser that plays a file. */
export type Screen = {
  clipId?: number;
  element: HTMLMediaElement;
  /** To reuse the oldest one. */
  lastUse: number;
  mediaId?: MediaId;
  volume?: GainNode;
};

export function isReady({
  error,
  readyState,
  seeking,
}: HTMLMediaElement): boolean {
  return (
    error !== null ||
    (!seeking && readyState >= HTMLMediaElement.HAVE_CURRENT_DATA)
  );
}

export function load(screen: Screen, { id, url }: Media): void {
  if (screen.mediaId !== id) {
    screen.mediaId = id;
    screen.element.src = url;
  }
}

export function play(element: HTMLMediaElement): void {
  if (element.paused) {
    element.play().catch(() => {
      // Paused before it could start
    });
  }
}
