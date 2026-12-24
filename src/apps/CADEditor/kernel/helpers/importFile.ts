import type { TopoDS_Shape, TopoDS_Shell } from 'replicad-opencascadejs';

import { cast, getOC, importSTEP, measureVolume, type Shape3D } from 'replicad';

import { type FileFormat } from '../../types/Feature';
import { explore } from './explore';
import { FeatureError } from './FeatureError';
import { getHashCode } from './getHashCode';

/** Every triangle becomes a face, which is heavy for the kernel. */
const MAX_TRIANGLES = 20_000;

const STL_PATH = '/import.stl';

export async function importFile(
  format: FileFormat,
  dataUrl: string,
): Promise<Shape3D[]> {
  const blob = await (await fetch(dataUrl)).blob();

  return format === 'step'
    ? (await importSTEP(blob)).solids
    : readSTL(await blob.arrayBuffer());
}

function createShell(faces: TopoDS_Shape[]): TopoDS_Shell {
  const oc = getOC();
  const shell = new oc.TopoDS_Shell();
  const builder = new oc.TopoDS_Builder();

  builder.MakeShell(shell);
  faces.forEach((face) => builder.Add(shell, face));

  return shell;
}

function createSolid(shells: TopoDS_Shell[]): Shape3D {
  const builder = new (getOC().BRepBuilderAPI_MakeSolid)();
  shells.forEach((shell) => builder.Add(shell));

  return cast(builder.Solid()).asShape3D();
}

/** Groups the faces linked by common edges. */
function groupConnected(faces: TopoDS_Shape[]): TopoDS_Shape[][] {
  const faceByEdge = new Map<number, number>();
  const parents = faces.map((_, index) => index);

  function getRoot(index: number): number {
    while (parents[index] !== index) {
      parents[index] = parents[parents[index]];
      index = parents[index];
    }
    return index;
  }

  faces.forEach((face, index) => {
    for (const edge of explore(face, 'TopAbs_EDGE')) {
      const hashCode = getHashCode(edge);
      const otherIndex = faceByEdge.get(hashCode);

      if (otherIndex === undefined) {
        faceByEdge.set(hashCode, index);
      } else {
        parents[getRoot(otherIndex)] = getRoot(index);
      }
    }
  });
  return [...Map.groupBy(faces, (_, index) => getRoot(index)).values()];
}

/** replicad's importSTL does not support what this OpenCascade version reads. */
function readSTL(buffer: ArrayBuffer): Shape3D[] {
  const oc = getOC();
  const mesh = new oc.TopoDS_Shell();
  const reader = new oc.StlAPI_Reader();

  oc.FS.writeFile(STL_PATH, new Uint8Array(buffer));

  try {
    if (!reader.Read(mesh, STL_PATH)) {
      throw new FeatureError('This STL file could not be read.');
    }
  } finally {
    oc.FS.unlink(STL_PATH);
    reader.delete();
  }
  const triangles = [...explore(mesh, 'TopAbs_FACE')];

  if (triangles.length > MAX_TRIANGLES) {
    throw new FeatureError(
      `This mesh is too detailed to be edited: the limit is ${MAX_TRIANGLES.toLocaleString('en')} triangles.`,
    );
  }
  const shells = groupConnected(triangles).map(createShell);
  const solids = shells.map((shell) => createSolid([shell]));
  // The surface of a cavity is turned inside out
  const hasCavity = solids.some((solid) => measureVolume(solid) < 0);

  return (hasCavity ? [createSolid(shells)] : solids).map((solid) =>
    solid.simplify().asShape3D(),
  );
}
