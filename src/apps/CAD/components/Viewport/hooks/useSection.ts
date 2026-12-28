import { useEffect, useMemo } from 'preact/hooks';

import { useCADStore } from '../../../store/useCADStore';
import { type Plane } from '../../../types/Model';
import { add, createPlane } from '../../../utils/plane';
import { type Scene3D } from '../helpers/Scene3D';

/** In millimetres, inside the bodies: a face right on the cut would flicker with it. */
const DEPTH = 0.001;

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

    const side = section.isFlipped ? -1 : 1;

    return {
      normal: add([0, 0, 0], normal, side),
      origin: add(origin, normal, -side * DEPTH),
    };
  }, [isSketching, section]);

  useEffect(() => scene?.setSection(plane), [plane, scene]);

  return plane;
}
