import type { TopoDS_Shape } from 'replicad-opencascadejs';

import { getOC } from 'replicad';

import { type Point3 } from '../../types/Feature';
import { type Plane } from '../../types/Model';

/**
 * Plane of a face, without the direction it faces. It is exact, unlike the one
 * of its mesh. Returns undefined for the faces that are not a part of a plane.
 */
export function getPlane(face: TopoDS_Shape): Plane | undefined {
  const { BRepAdaptor_Surface, GeomAbs_SurfaceType, TopoDS } = getOC();
  const adaptor = new BRepAdaptor_Surface(TopoDS.Face(face), false);

  if (adaptor.GetType() !== GeomAbs_SurfaceType.GeomAbs_Plane) {
    adaptor.delete();
    return;
  }
  const plane = adaptor.Plane();
  const axis = plane.Axis();
  const [origin, normal] = [axis.Location(), axis.Direction()].map(
    (item): Point3 => {
      const point: Point3 = [item.X(), item.Y(), item.Z()];
      item.delete();

      return point;
    },
  );
  [axis, plane, adaptor].forEach((item) => item.delete());

  return { normal, origin };
}
