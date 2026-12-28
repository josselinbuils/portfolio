import { useMemo, useRef, useState } from 'preact/hooks';

import { updateDraft } from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import { type FeatureOf, type Hole } from '../../../types/Feature';
import { type Body } from '../../../types/Model';
import {
  createHole,
  getHoleTargets,
  type HoleContext,
  type HoleSketch,
  type HoleTargets,
} from '../../../utils/holes';
import { projectEdge } from '../../../utils/projectEdge';
import { getHoleRadius } from '../../../utils/screws';
import { createFaceRef, resolveEdge } from '../../../utils/topologyRefs';
import { getTolerance } from '../helpers/getTolerance';
import { type PickResult, type Scene3D } from '../helpers/Scene3D';

const SNAP_TOLERANCE_PX = 9;
const NO_BODIES: Body[] = [];

export type HoleEditor = {
  bodies: Body[];
  context: HoleContext;
  /** Moves one of the holes under the pointer, as long as it is on a flat face. */
  dragHole: (event: PointerEvent, index: number, isFirst: boolean) => void;
  movePointer: (event: PointerEvent, item: PickResult | undefined) => void;
  /** Where a click would make a hole. */
  pendingHole: Hole | undefined;
  /** Adds a hole on the face that is clicked. */
  placeHole: (event: PointerEvent, item: PickResult | undefined) => void;
};

/** Places the holes of the edited step on the bodies, as they are before it. */
export function useHoleEditor(
  scene: Scene3D | undefined,
  feature: FeatureOf<'hole'> | undefined,
  bodies: Body[] = NO_BODIES,
  sketches: (HoleSketch & { id: string })[],
): HoleEditor {
  const [pendingHole, setPendingHole] = useState<Hole>();
  /** The last ones, as the pointer often moves over the same face. */
  const targetsRef = useRef<{ sources: unknown[]; targets: HoleTargets }>(
    undefined,
  );

  const context = useMemo(
    (): HoleContext => ({
      getEdge: (ref, plane) => {
        const body = bodies.find(({ id }) => id === ref.bodyId);
        const edge = body && resolveEdge(ref, body);

        return edge && projectEdge(body, edge, plane);
      },
      getSketch: (id) => sketches.find((sketch) => sketch.id === id),
    }),
    [bodies, sketches],
  );

  function findHole(
    event: PointerEvent,
    item: PickResult | undefined,
    isOnCircles: boolean,
  ): Hole | undefined {
    const face =
      item?.kind === 'face' ? createFaceRef(item, bodies) : undefined;

    if (!scene || !feature || !face) {
      return;
    }
    const body = bodies.find(({ id }) => id === face.bodyId)!;
    const radius = getHoleRadius(feature);
    const sources = [body, face.index, sketches, radius];
    const { current } = targetsRef;
    const targets = sources.every(
      (source, index) => source === current?.sources[index],
    )
      ? current!.targets
      : getHoleTargets(face, body, sketches, radius);
    const point = scene.getPlanePoint(event, targets.plane);
    targetsRef.current = { sources, targets };

    return (
      point &&
      createHole(targets, point, {
        gridStep: scene.gridStep,
        isOnCircles,
        tolerance: getTolerance(event, SNAP_TOLERANCE_PX) * scene.unitsPerPixel,
      })
    );
  }

  return {
    bodies,
    context,
    dragHole: (event, index, isFirst) => {
      const hole = findHole(event, scene?.pick(event, 'face'), false);

      if (
        feature &&
        hole &&
        JSON.stringify(hole) !== JSON.stringify(feature.holes[index])
      ) {
        updateDraft(
          { ...feature, holes: feature.holes.with(index, hole) },
          !isFirst,
        );
      }
    },
    movePointer: (event, item) => setPendingHole(findHole(event, item, true)),
    pendingHole,
    placeHole: (event, item) => {
      const hole = findHole(event, item, true);

      if (feature && hole) {
        updateDraft({ ...feature, holes: [...feature.holes, hole] });
      }
      useCADStore.setState({
        editedSize: undefined,
        selectedHoleIndex: feature && hole ? feature.holes.length : undefined,
      });
    },
  };
}
