import { type Input } from 'mediabunny';

import { type Media } from '../types/Media';
import { readFile } from './helpers/readFile';

/** Enough for a 4K film. In pixels. */
const PICTURE_SIDE_MAX = 4096;
/** Enough to know the number of pictures per second. */
const READ_PACKETS = 100;

type Content = Omit<Media, 'file' | 'id' | 'name' | 'url'>;

/** Fails with a message for the visitor when the browser cannot read the file. */
export async function openMedia(
  file: File,
  id: string = crypto.randomUUID(),
): Promise<Media> {
  const media = await (file.type.startsWith('image/')
    ? openPicture(file)
    : readFile(file, async (input) => openRecording(file.name, input)));

  return {
    ...media,
    file,
    id,
    name: file.name.replace(/\.\w+$/, ''),
    url: URL.createObjectURL(file),
  };
}

async function openPicture(file: File): Promise<Content> {
  let image = await createImageBitmap(file).catch(() => {
    throw new Error(`This browser cannot read the picture ${file.name}.`);
  });
  const side = Math.max(image.height, image.width);

  if (side > PICTURE_SIDE_MAX) {
    const original = image;

    image = await createImageBitmap(original, {
      resizeQuality: 'high',
      resizeWidth: Math.round((original.width * PICTURE_SIDE_MAX) / side),
    });
    original.close();
  }
  const { height, width } = image;

  return {
    duration: Infinity,
    hasSound: false,
    height,
    image,
    kind: 'picture',
    width,
  };
}

async function openRecording(name: string, input: Input): Promise<Content> {
  if (!(await input.canRead())) {
    throw new Error(`${name} is not a video, a picture or a sound file.`);
  }
  const video = await input.getPrimaryVideoTrack();
  const audio = await input.getPrimaryAudioTrack();
  const hasSound = (await audio?.canDecode()) ?? false;

  if (video) {
    if (!(await video.canDecode())) {
      const codec = (await video.getCodec()) ?? 'its format';
      throw new Error(
        `This browser cannot read ${name} (${codec.toUpperCase()}).`,
      );
    }
    const { averagePacketRate } = await video.computePacketStats(READ_PACKETS);

    return {
      duration: await video.computeDuration(),
      frameRate: averagePacketRate,
      hasSound,
      height: await video.getDisplayHeight(),
      kind: 'video',
      width: await video.getDisplayWidth(),
    };
  }
  if (!audio || !hasSound) {
    throw new Error(`This browser cannot read the sound of ${name}.`);
  }
  return {
    duration: await audio.computeDuration(),
    hasSound,
    height: 0,
    kind: 'sound',
    width: 0,
  };
}
