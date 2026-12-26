import { getOC, type Shape3D } from 'replicad';

import { type BooleanOperation } from '../../types/Feature';

export function isValid({ wrapped }: Shape3D): boolean {
  const analyzer = new (getOC().BRepCheck_Analyzer)(wrapped);
  const result = analyzer.IsValid();
  analyzer.delete();

  return result;
}

export function runBoolean(
  target: Shape3D,
  tool: Shape3D,
  operation: BooleanOperation,
): Shape3D {
  const method = operation === 'join' ? 'fuse' : operation;

  try {
    const result = target[method](tool);

    if (isValid(result)) {
      return result;
    }
    result.delete();
  } catch {
    // Handled like an invalid result
  }
  // Merging the faces that are almost coplanar is what breaks some solids
  return target[method](tool, { simplify: false });
}
