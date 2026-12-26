import { type Face, getOC } from 'replicad';

import { type Point3 } from '../../types/Feature';

type Cylinder = { center: Point3; direction: Point3; radius: number };

/** Returns undefined for the faces that are not a part of a cylinder. */
export function getCylinder(face: Face): Cylinder | undefined {
  if (face.geomType !== 'CYLINDRE') {
    return;
  }
  const adaptor = new (getOC().BRepAdaptor_Surface)(face.wrapped, false);
  const cylinder = adaptor.Cylinder();
  const axis = cylinder.Axis();
  const [center, direction] = [axis.Location(), axis.Direction()].map(
    (item): Point3 => {
      const point: Point3 = [item.X(), item.Y(), item.Z()];
      item.delete();

      return point;
    },
  );
  const radius = cylinder.Radius();
  [axis, cylinder, adaptor].forEach((item) => item.delete());

  return { center, direction, radius };
}
