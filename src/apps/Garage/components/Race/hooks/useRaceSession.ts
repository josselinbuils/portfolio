import { type RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { type Vehicle } from '../../../vehicles';
import { type RaceSession, type RaceView } from '../helpers/RaceSession';

/** Draws the races in the container, as large as the size, and first from the seat or not. */
export function useRaceSession(
  containerRef: RefObject<HTMLElement | null>,
  vehicle: Vehicle,
  isInside: boolean,
  width: number,
  height: number,
): { hasFailed: boolean; session?: RaceSession; view?: RaceView } {
  const [hasFailed, setHasFailed] = useState(false);
  const [session, setSession] = useState<RaceSession>();
  const [view, setView] = useState<RaceView>();
  const isFirstInsideRef = useRef(isInside);

  useEffect(() => {
    let isClosed = false;
    let newSession: RaceSession | undefined;

    const load = async () => {
      const module = await import('../helpers/RaceSession');
      newSession = await module.RaceSession.open(
        containerRef.current!,
        vehicle,
        isFirstInsideRef.current,
        setView,
      );

      if (isClosed) {
        newSession.dispose();
      } else {
        setSession(newSession);
      }
    };
    load().catch((error: unknown) => {
      console.error(error);
      setHasFailed(true);
    });

    return () => {
      isClosed = true;
      newSession?.dispose();
    };
  }, [containerRef, vehicle]);

  useEffect(() => {
    if (width > 0 && height > 0) {
      session?.setSize({ height, width });
    }
  }, [height, session, width]);

  return { hasFailed, session, view };
}
