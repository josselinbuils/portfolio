export type PictureType = 'image/png' | 'image/webp';

/** Undefined when it is not a picture that the app makes, as the visitors receive it. */
export function getPictureType(picture: Buffer): PictureType | undefined {
  if (picture.subarray(0, 8).toString('latin1') === '\x89PNG\r\n\x1a\n') {
    return 'image/png';
  }
  if (
    picture.subarray(0, 4).toString('latin1') === 'RIFF' &&
    picture.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
}
