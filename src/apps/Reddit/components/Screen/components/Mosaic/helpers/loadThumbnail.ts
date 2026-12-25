import { getBaseURL } from '@/platform/utils/getBaseURL';

/** Loads a picture whose pixels can be read. */
export async function loadThumbnail(url: string): Promise<HTMLImageElement> {
  const response = await fetch(
    `${getBaseURL()}/api/Reddit/thumbnail?url=${encodeURIComponent(url)}`,
  );

  if (!response.ok) {
    throw new Error(`Unable to load the thumbnail: ${response.status}`);
  }
  const image = new Image();

  image.src = (await response.json()) as string;
  await image.decode();

  return image;
}
