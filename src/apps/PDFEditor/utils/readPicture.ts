export type Picture = {
  /** PNG or JPEG. */
  file: Blob;
  /** In pixels, once upright. */
  height: number;
  width: number;
};

const EXIF_HEADER = 0x45786966;
const ORIENTATION_TAG = 0x0112;

/** The one that a camera writes in a JPEG file, 1 being upright. */
export function getOrientation(view: DataView): number {
  for (let offset = 0; offset + 14 < view.byteLength; offset++) {
    if (view.getUint32(offset) !== EXIF_HEADER) {
      continue;
    }
    const start = offset + 6;
    const isLittleEndian = view.getUint16(start) === 0x4949;
    const directory = start + view.getUint32(start + 4, isLittleEndian);

    if (directory + 2 > view.byteLength) {
      return 1;
    }
    const count = view.getUint16(directory, isLittleEndian);

    for (let index = 0; index < count; index++) {
      const entry = directory + 2 + index * 12;

      if (entry + 10 > view.byteLength) {
        return 1;
      }
      if (view.getUint16(entry, isLittleEndian) === ORIENTATION_TAG) {
        return view.getUint16(entry + 8, isLittleEndian);
      }
    }
    return 1;
  }
  return 1;
}

/** Prepares a picture for a PDF, that only takes PNG and JPEG files. */
export async function readPicture(file: Blob): Promise<Picture> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('This picture cannot be read.');
  });
  const { height, width } = image;

  try {
    return {
      file:
        file.type === 'image/jpeg' || file.type === 'image/png'
          ? file
          : await toPNG(image),
      height,
      width,
    };
  } finally {
    image.close();
  }
}

async function toPNG(image: ImageBitmap): Promise<Blob> {
  const canvas = new OffscreenCanvas(image.width, image.height);

  canvas.getContext('2d')?.drawImage(image, 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}
