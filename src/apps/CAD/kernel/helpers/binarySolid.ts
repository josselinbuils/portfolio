import { cast, getOC, localGC, type Shape3D } from 'replicad';

const FILE_PATH = '/solid';

export function readBinarySolid(data: Uint8Array): Shape3D {
  const { BinTools, FS, Message_ProgressRange, TopoDS_Shape } = getOC();
  const [register, clean] = localGC();

  try {
    const shape = register(new TopoDS_Shape());
    FS.writeFile(FILE_PATH, data);
    BinTools.Read(shape, FILE_PATH, register(new Message_ProgressRange()));

    return cast(shape) as Shape3D;
  } finally {
    FS.unlink(FILE_PATH);
    clean();
  }
}

/** Unlike the text of the kernel, it keeps the exact numbers. */
export function writeBinarySolid(solid: Shape3D): Uint8Array {
  const { BinTools, FS, Message_ProgressRange } = getOC();
  const [register, clean] = localGC();

  try {
    BinTools.Write(
      solid.wrapped,
      FILE_PATH,
      register(new Message_ProgressRange()),
    );
    return FS.readFile(FILE_PATH);
  } finally {
    FS.unlink(FILE_PATH);
    clean();
  }
}
