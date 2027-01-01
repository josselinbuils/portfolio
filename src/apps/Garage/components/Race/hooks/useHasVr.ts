import { useEffect, useState } from 'preact/hooks';

/** Whether the browser can show things in a headset. */
export function useHasVr(): boolean {
  const [hasVr, setHasVr] = useState(false);

  useEffect(() => {
    navigator.xr?.isSessionSupported('immersive-vr').then(setHasVr, () => {
      // The page is not allowed to
    });
  }, []);

  return hasVr;
}
