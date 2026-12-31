import { useEffect, useState } from 'preact/hooks';

import { type CataloguePart } from '../../../../../types/CataloguePart';
import { downloadShape } from '../../../../../utils/partsLibrary/libraryClient';
import { type LaidPart, layPart } from '../helpers/layPart';

/** The part before stays until the new one is there. Undefined when it has no preview in 3D. */
export function useLaidPart({
  id,
  shapeUrl,
}: CataloguePart): (LaidPart & { id: string }) | undefined {
  const [part, setPart] = useState<LaidPart & { id: string }>();

  useEffect(() => {
    const download = new AbortController();
    const load = async () => {
      const [{ GLTFLoader }, shape] = await Promise.all([
        import('three/addons/loaders/GLTFLoader.js'),
        shapeUrl ? downloadShape(shapeUrl, download.signal) : undefined,
      ]);
      return (
        shape && layPart((await new GLTFLoader().parseAsync(shape, '')).scene)
      );
    };
    const update = (newPart?: LaidPart) => {
      if (!download.signal.aborted) {
        setPart(newPart && { ...newPart, id });
      }
    };
    // There is still the picture
    load().then(update, () => update());

    return () => download.abort();
  }, [id, shapeUrl]);

  return part;
}
