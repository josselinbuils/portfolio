import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { updateDraft } from '../../../store/actions';
import { type FeatureOf } from '../../../types/Feature';
import { type Body } from '../../../types/Model';
import { getWallAxis } from '../helpers/getWallAxis';
import { type Scene3D } from '../helpers/Scene3D';
import { DistanceArrow } from './DistanceArrow';

/** Walls are thinner than what is drawn on the grid. */
const MAX_STEP = 0.5;

export type HollowArrowProps = {
  /** As they are before being hollowed. */
  bodies: Body[];
  hollow: FeatureOf<'hollow'>;
  scene: Scene3D;
};

/** Arrow to drag to change the thickness of the walls. */
export const HollowArrow: FunctionComponent<HollowArrowProps> = ({
  bodies,
  hollow,
  scene,
}) => {
  const { bodyId, faces } = hollow;
  const axis = useMemo(
    () => getWallAxis({ bodyId, faces }, bodies),
    [bodies, bodyId, faces],
  );
  const step = Math.min(scene.gridStep, MAX_STEP);

  return axis ? (
    <DistanceArrow
      axis={axis}
      distance={hollow.thickness}
      label="Thickness"
      onChange={(distance, isFirst) =>
        updateDraft(
          { ...hollow, thickness: Math.max(distance, step) },
          !isFirst,
        )
      }
      scene={scene}
      step={step}
    />
  ) : null;
};
