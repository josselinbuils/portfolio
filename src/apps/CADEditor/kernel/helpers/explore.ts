import type { TopoDS_Shape } from 'replicad-opencascadejs';

import { getOC } from 'replicad';

/** Items shared by several parents come several times. */
export function* explore(
  shape: TopoDS_Shape,
  type: 'TopAbs_EDGE' | 'TopAbs_FACE',
): Generator<TopoDS_Shape> {
  const { TopAbs_ShapeEnum, TopExp_Explorer } = getOC();
  const explorer = new TopExp_Explorer(
    shape,
    TopAbs_ShapeEnum[type],
    TopAbs_ShapeEnum.TopAbs_SHAPE,
  );

  while (explorer.More()) {
    yield explorer.Current();
    explorer.Next();
  }
  explorer.delete();
}
