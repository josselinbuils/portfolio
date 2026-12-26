import { useEffect, useMemo } from 'preact/hooks';

import { useCADStore } from '../../../store/useCADStore';
import { type Plane } from '../../../types/Model';
import { add, createPlane } from '../../../utils/plane';
import { type Scene3D } from '../helpers/Scene3D';

/** Cuts the bodies, except the ones that are being drawn on. */
export function useSection(
  scene: Scene3D | undefined,
  isSketching: boolean,
): Plane | undefined {
  const section = useCADStore((state) => state.section);

  const plane = useMemo(() => {
    if (!section || isSketching) {
      return;
    }
    const { normal, origin } = createPlane(section.plane, section.offset);

    return {
      normal: add([0, 0, 0], normal, section.isFlipped ? -1 : 1),
      origin,
    };
  }, [isSketching, section]);

  useEffect(() => scene?.setSection(plane), [plane, scene]);

  return plane;
}
