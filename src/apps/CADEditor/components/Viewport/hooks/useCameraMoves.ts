import { useEffect, useReducer } from 'preact/hooks';

import { type Scene3D } from '../helpers/Scene3D';

/** Renders the component again each time the camera moves. */
export function useCameraMoves(scene: Scene3D): void {
  const [, refresh] = useReducer((count: number) => count + 1, 0);

  useEffect(() => scene.subscribe(() => refresh(undefined)), [scene]);
}
