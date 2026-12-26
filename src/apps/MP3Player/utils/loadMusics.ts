import { getBaseURL } from '@/platform/utils/getBaseURL';
import { preloadImage } from '@/platform/utils/preloadImage';

import { type Music } from '../interfaces/Music';
import { type MusicList } from '../interfaces/MusicList';

export async function loadMusics(
  { jamendoTag, search }: MusicList,
  jamendoOrder: string,
): Promise<Music[]> {
  const params = new URLSearchParams({ order: jamendoOrder });

  if (jamendoTag) {
    params.set('tag', jamendoTag);
  }
  if (search) {
    params.set('search', search);
  }
  const response = await fetch(
    `${getBaseURL()}/api/MP3Player/tracks?${params}`,
  );

  if (!response.ok) {
    throw new Error(`Unable to load the tracks: ${response.status}`);
  }
  const musics = (await response.json()) as Music[];
  await Promise.all(
    musics.slice(0, 10).map(({ image }) => preloadImage(image)),
  );
  return musics;
}
