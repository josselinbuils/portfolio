import { type RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

interface GameMessage {
  windowColors?: { background: string; title: string };
}

/** Gives the window the colors that the game sends for its current level. */
export function useWindowColors(
  frameRef: RefObject<HTMLIFrameElement | null>,
): void {
  useEffect(() => {
    const handleMessage = ({
      data,
      source,
    }: MessageEvent<GameMessage | null>) => {
      const frame = frameRef.current;

      if (frame && source === frame.contentWindow && data?.windowColors) {
        const { background, title } = data.windowColors;
        const style = frame.closest('dialog')?.style;

        style?.setProperty('--teravia-background', background);
        style?.setProperty('--teravia-title', title);
      }
    };

    window.addEventListener('message', handleMessage);

    return () => window.removeEventListener('message', handleMessage);
  }, [frameRef]);
}
