import { type FunctionComponent } from 'preact';

import { updateDraft } from '../../../store/actions';
import { type FeatureOf } from '../../../types/Feature';
import { type Body } from '../../../types/Model';
import { getThreadCylinder } from '../../../utils/threads';
import { type Scene3D } from '../helpers/Scene3D';
import { DistanceArrow } from './DistanceArrow';

export type ThreadArrowProps = {
  bodies: Body[] | undefined;
  feature: FeatureOf<'thread'>;
  scene: Scene3D;
};

/** Changes the length of a thread that stops before the end of its cylinder. */
export const ThreadArrow: FunctionComponent<ThreadArrowProps> = ({
  bodies,
  feature,
  scene,
}) => {
  const cylinder = getThreadCylinder(
    feature,
    bodies?.find(({ id }) => id === feature.on?.bodyId),
  );

  return !feature.isWhole && cylinder ? (
    <DistanceArrow
      axis={{ normal: cylinder.direction, origin: cylinder.origin }}
      distance={feature.length}
      label="Length"
      onChange={(length, isFirst) => {
        if (length > 0 && length <= cylinder.length) {
          updateDraft({ ...feature, length }, !isFirst);
        }
      }}
      scene={scene}
    />
  ) : null;
};
