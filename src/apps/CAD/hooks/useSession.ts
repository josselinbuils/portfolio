import { useEffect } from 'preact/hooks';

import { loadSession } from '../store/projectActions';

/** Finds the projects of the owner again when the app opens. */
export function useSession(): void {
  useEffect(() => {
    void loadSession();
  }, []);
}
