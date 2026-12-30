import { type FunctionComponent } from 'preact';

import { updateDraft } from '../../../store/actions';
import { type FeatureOf } from '../../../types/Feature';
import { getLengths } from '../../../utils/fasteners';
import { add } from '../../../utils/plane';
import { type ScrewsPlan } from '../../../utils/screwPlan/planScrews';
import { type Scene3D } from '../helpers/Scene3D';
import { DistanceArrow } from './DistanceArrow';

export type ScrewArrowProps = {
  feature: FeatureOf<'screw'>;
  plan: ScrewsPlan;
  scene: Scene3D;
};

/** Arrow at the end of the first screw, to drag to the other lengths that exist. */
export const ScrewArrow: FunctionComponent<ScrewArrowProps> = ({
  feature,
  plan: { head, length, proposedLength, screws, seat, thread },
  scene,
}) => {
  const { direction, origin } = screws[0].frame;

  return (
    <DistanceArrow
      axis={{ normal: direction, origin: add(origin, direction, seat) }}
      distance={feature.length ?? length}
      label="Length"
      onChange={(distance, isFirst) => {
        const nearest = getLengths(thread, head).reduce((best, other) =>
          Math.abs(other - distance) < Math.abs(best - distance) ? other : best,
        );

        updateDraft(
          {
            ...feature,
            length: nearest === proposedLength ? undefined : nearest,
          },
          !isFirst,
        );
      }}
      scene={scene}
      step={1}
    />
  );
};
