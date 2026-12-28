import { cast, getOC, type Shape3D } from 'replicad';

import { type BooleanOperation } from '../../types/Feature';

/** In radians, the faces that are closer than that are merged. */
const ANGULAR_TOLERANCE = 1e-3;

/**
 * The booleans of replicad change the shapes that they are given, although the
 * body is still the one of the previous step.
 */
export function combineShapes(
  target: Shape3D,
  tool: Shape3D | Shape3D[],
  operation: BooleanOperation,
  { simplify }: { simplify: boolean },
): Shape3D {
  const {
    BRepAlgoAPI_Common,
    BRepAlgoAPI_Cut,
    BRepAlgoAPI_Fuse,
    NCollection_List_TopoDS_Shape,
  } = getOC();
  const Builder = {
    cut: BRepAlgoAPI_Cut,
    intersect: BRepAlgoAPI_Common,
    join: BRepAlgoAPI_Fuse,
  }[operation];
  const builder = new Builder();
  const targets = new NCollection_List_TopoDS_Shape([target.wrapped]);
  const tools = new NCollection_List_TopoDS_Shape(
    [tool].flat().map(({ wrapped }) => wrapped),
  );

  try {
    builder.SetNonDestructive(true);
    builder.SetArguments(targets);
    builder.SetTools(tools);
    builder.Build();

    if (simplify) {
      builder.SimplifyResult(true, true, ANGULAR_TOLERANCE);
    }
    return cast(builder.Shape()) as Shape3D;
  } finally {
    [builder, targets, tools].forEach((item) => item.delete());
  }
}

export function isValid({ wrapped }: Shape3D): boolean {
  const analyzer = new (getOC().BRepCheck_Analyzer)(wrapped);
  const result = analyzer.IsValid();
  analyzer.delete();

  return result;
}

export function runBoolean(
  target: Shape3D,
  tool: Shape3D | Shape3D[],
  operation: BooleanOperation,
): Shape3D {
  try {
    const result = combineShapes(target, tool, operation, { simplify: true });

    if (isValid(result)) {
      return result;
    }
    result.delete();
  } catch {
    // Handled like an invalid result
  }
  // Merging the faces that are almost coplanar is what breaks some solids
  return combineShapes(target, tool, operation, { simplify: false });
}
