import { type FunctionComponent } from 'preact';

import { updateSection } from '../../../store/actions';
import { type Section } from '../../../store/useCADStore';
import { add, createPlane, dot, subtract } from '../../../utils/plane';
import { type Scene3D } from '../helpers/Scene3D';
import { DistanceArrow } from './DistanceArrow';

export type SectionArrowProps = { scene: Scene3D; section: Section };

export const SectionArrow: FunctionComponent<SectionArrowProps> = ({
  scene,
  section: { offset, plane },
}) => {
  const { normal, origin } = createPlane(plane);
  const center = scene.getBodiesCenter();

  return (
    <DistanceArrow
      axis={{
        normal,
        origin: add(center, normal, dot(subtract(origin, center), normal)),
      }}
      distance={offset}
      label="Distance"
      onChange={(distance) => updateSection({ offset: distance })}
      scene={scene}
    />
  );
};
