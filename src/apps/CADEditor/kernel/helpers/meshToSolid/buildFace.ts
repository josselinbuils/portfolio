import type {
  Geom_Surface,
  TopoDS_Edge,
  TopoDS_Face,
  TopoDS_Wire,
} from 'replicad-opencascadejs';

import { getOC, localGC } from 'replicad';

import { getPlaneAxes } from '../../../utils/plane';
import { getAxis, type Surface } from './surface';

/** The edges of each loop turn counterclockwise, seen from the outside. */
export function buildFace(
  surface: Surface,
  loops: TopoDS_Edge[][],
  isReversed: boolean,
): TopoDS_Face {
  const oc = getOC();
  const [register, free] = localGC();

  try {
    const wires = loops.map((edges) => register(createWire(edges)));
    const { x, y, z } = surface;
    const axis = getAxis(surface);
    const position = register(
      new oc.gp_Ax3(
        register(new oc.gp_Pnt(x, y, z)),
        register(new oc.gp_Dir(axis.x, axis.y, axis.z)),
        // Where the coordinates of the surface start
        register(new oc.gp_Dir(...getPlaneAxes({ normal: axis.toArray() }).x)),
      ),
    );

    if (surface.kind === 'plane') {
      const face = register(
        new oc.BRepBuilderAPI_MakeFace(register(new oc.gp_Pln(position))),
      ).Face();
      const builder = register(new oc.TopoDS_Builder());
      wires.forEach((wire) => builder.Add(face, wire));

      return face;
    }
    const geometry = register(createGeometry());

    if (wires.length === 0) {
      return orient(
        register(new oc.BRepBuilderAPI_MakeFace(geometry, 1e-7)).Face(),
      );
    }
    // Computes the curves in the coordinates of the surface, and adds the seams
    const fix = register(new oc.ShapeFix_Face());
    fix.Init(geometry, 1e-7, true);
    wires.forEach((wire) =>
      fix.Add(isReversed ? oc.TopoDS.Wire(wire.Reversed()) : wire),
    );
    fix.Perform();

    return orient(fix.Face());

    function createGeometry(): Geom_Surface {
      const { angle, kind, radius, tube } = surface;

      switch (kind) {
        case 'cone':
          return new oc.Geom_ConicalSurface(position, angle, radius);
        case 'cylinder':
          return new oc.Geom_CylindricalSurface(position, radius);
        case 'sphere':
          return new oc.Geom_SphericalSurface(position, tube);
        default: {
          const torus = register(
            new oc.BRepPrimAPI_MakeTorus(
              register(position.Ax2()),
              radius,
              tube,
            ),
          );
          return oc.BRep_Tool.Surface(torus.Face());
        }
      }
    }
  } finally {
    free();
  }

  function orient(face: TopoDS_Face): TopoDS_Face {
    return isReversed ? oc.TopoDS.Face(face.Reversed()) : face;
  }
}

function createWire(edges: TopoDS_Edge[]): TopoDS_Wire {
  const oc = getOC();
  const builder = new oc.TopoDS_Builder();
  const wire = new oc.TopoDS_Wire();

  builder.MakeWire(wire);
  edges.forEach((edge) => builder.Add(wire, edge));
  wire.Closed(true);
  builder.delete();

  return wire;
}
