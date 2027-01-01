/** A file used in the film. It stays on the disk. */
export type Media = {
  /** In seconds. Infinity for a picture. */
  duration: number;
  file: File;
  /** Pictures per second. */
  frameRate?: number;
  hasSound: boolean;
  /** 0 for a sound, as `width`. */
  height: number;
  id: MediaId;
  /** Of a picture. */
  image?: ImageBitmap;
  kind: 'picture' | 'sound' | 'video';
  /** Of the file, without its extension. */
  name: string;
  /** Address of the file in the browser. */
  url: string;
  width: number;
};

export type MediaId = string;

/** Without those of the files that are not found any more. */
export type MediaList = Partial<Record<MediaId, Media>>;
