import { type FunctionComponent } from 'preact';

import { updateDraft } from '../../../store/actions';
import { type FeatureOf } from '../../../types/Feature';
import { type CutAxis } from '../../../utils/cutAxis';
import { type Scene3D } from '../helpers/Scene3D';
import { DistanceArrow } from './DistanceArrow';

export type LidArrowProps = {
  axis: CutAxis;
  lid: FeatureOf<'lid'>;
  scene: Scene3D;
};

/** Arrow to drag to change the height of the cut, which stays in the body. */
export const LidArrow: FunctionComponent<LidArrowProps> = ({
  axis,
  lid,
  scene,
}) => {
  const { gridStep } = scene;

  return (
    <DistanceArrow
      axis={axis}
      distance={lid.height}
      label="Cut at"
      onChange={(distance, isFirst) => {
        const height = Math.max(
          Math.min(distance, axis.length - gridStep),
          gridStep,
        );
        updateDraft({ ...lid, height }, !isFirst);
      }}
      scene={scene}
    />
  );
};
