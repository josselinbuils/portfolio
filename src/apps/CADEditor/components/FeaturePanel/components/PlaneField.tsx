import { type FunctionComponent } from 'preact';

import { useCADStore } from '../../../store/useCADStore';
import { type BasePlane, type FaceRef } from '../../../types/Feature';
import { getBodyName } from '../../../utils/features';
import { SelectField } from '../../SelectField';
import { BASE_PLANES } from '../constants';

export type PlaneFieldProps = {
  onChange: (plane: BasePlane) => void;
  plane: BasePlane | FaceRef;
};

/** The faces are picked on the bodies. */
export const PlaneField: FunctionComponent<PlaneFieldProps> = ({
  onChange,
  plane,
}) => {
  const { history } = useCADStore();
  const isFace = typeof plane === 'object';

  return (
    <SelectField
      label="Plane"
      onChange={(value) => onChange(value as BasePlane)}
      options={[
        ...BASE_PLANES.map((item) => [item.plane, item.label]),
        ...(isFace
          ? [['', `Face of ${getBodyName(history.present, plane.bodyId)}`]]
          : []),
      ]}
      value={isFace ? '' : plane}
    />
  );
};
