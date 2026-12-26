import { type FunctionComponent } from 'preact';

import { updateDraft } from '../../../store/actions';
import { type Feature, type FeatureOf } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import {
  getDirection,
  getSideExtent,
  setDistance,
} from '../../../utils/extrusion';
import { add } from '../../../utils/plane';
import { type Scene3D } from '../helpers/Scene3D';
import { DistanceArrow } from './DistanceArrow';

export type ExtrusionArrowsProps = {
  /** From where the extrusion starts. */
  axis: Plane;
  extrusion: FeatureOf<'extrude'>;
  features: Feature[];
  scene: Scene3D;
};

/** Arrows to drag to change the distance of each side that has one. */
export const ExtrusionArrows: FunctionComponent<ExtrusionArrowsProps> = ({
  axis,
  extrusion,
  features,
  scene,
}) => {
  const { distance, isSymmetric, otherSide } = extrusion;
  // The arrow is at one of the ends, the distance is between both of them
  const ratio = isSymmetric ? 2 : 1;

  return (
    <>
      {getSideExtent(extrusion) === 'distance' && (
        <DistanceArrow
          axis={axis}
          distance={distance / ratio}
          isTurning
          label="Distance"
          onChange={(value, isFirst) =>
            updateDraft(
              setDistance(
                extrusion,
                isSymmetric ? Math.abs(value) * ratio : value,
                features,
              ),
              !isFirst,
            )
          }
          scene={scene}
        />
      )}
      {otherSide && getSideExtent(otherSide) === 'distance' && (
        <DistanceArrow
          axis={{
            ...axis,
            normal: add([0, 0, 0], axis.normal, -getDirection(extrusion, axis)),
          }}
          distance={otherSide.distance}
          label="Distance of the second side"
          onChange={(value, isFirst) =>
            updateDraft(
              { ...extrusion, otherSide: { ...otherSide, distance: value } },
              !isFirst,
            )
          }
          scene={scene}
        />
      )}
    </>
  );
};
