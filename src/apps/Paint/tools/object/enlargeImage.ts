import { type ToolListenerData } from '../../types/ToolDescriptor';
import { runModels } from './helpers/runModels';
import { enlarge, getEnlargedPixelsMax } from './helpers/vision/vision';
import { useObjectStore } from './useObjectStore';

/** Doubles the size of the image, with more details than an interpolation. */
export async function enlargeImage(
  data: ToolListenerData,
  showImage: (image: ImageData) => void,
): Promise<void> {
  const { getRevision, mainCanvas, snapshot } = data;
  const pixels = mainCanvas.width * mainCanvas.height;
  const pixelsMax = await getEnlargedPixelsMax();

  if (useObjectStore.getState().status !== 'idle') {
    return;
  }

  if (pixels > pixelsMax) {
    fail(
      `This image is too large to be enlarged: ${toMegapixels(pixels)}, for a maximum of ${toMegapixels(pixelsMax)} on this device.`,
    );
    return;
  }

  const retry = () => void enlargeImage(data, showImage);
  const revision = getRevision();

  useObjectStore.setState({ ratio: 0 });
  const image = await runModels('enlarging', ['upscaler'], retry, () =>
    enlarge(mainCanvas),
  );

  if (image && revision === getRevision()) {
    snapshot();
    showImage(image);
  } else if (image) {
    fail('The image has changed, so it was not enlarged.', retry);
  }
}

function fail(message: string, retry?: () => void): void {
  useObjectStore.setState({ failure: { message, retry } });
}

function toMegapixels(pixels: number): string {
  return `${(pixels / 1e6).toFixed(1)} MP`;
}
