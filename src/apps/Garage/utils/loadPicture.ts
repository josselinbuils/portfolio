import { ImageBitmapLoader, SRGBColorSpace, Texture } from 'three';

const loader = new ImageBitmapLoader().setOptions({
  imageOrientation: 'flipY',
  premultiplyAlpha: 'none',
});

/** It is decoded while the page goes on: the large ones would stop it otherwise. */
export async function loadPicture(url: string): Promise<Texture> {
  const picture = new Texture(await loader.loadAsync(url));
  picture.colorSpace = SRGBColorSpace;
  picture.flipY = false;
  picture.needsUpdate = true;

  return picture;
}
