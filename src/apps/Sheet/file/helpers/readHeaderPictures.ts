import { type FilePart } from '../../types/OpenedFile';
import { type HeaderPicture } from '../../types/PrintSettings';
import { readImage } from './readObjects';
import { type Parts, readRelations } from './relations';
import { readPart } from './zip';

/** In the old format of the drawings, which is not always valid XML. */
const SHAPE = /<v:shape\s[\s\S]*?<\/v:shape>/g;

/** Pictures of the headers and footers of a sheet, by place. */
export async function readHeaderPictures(
  parts: Parts,
  path: string,
): Promise<Map<string, HeaderPicture>> {
  const pictures = new Map<string, HeaderPicture>();
  const source = await readPart(parts.get(path) as FilePart);
  const relations = await readRelations(parts, path);

  for (const [shape] of source.matchAll(SHAPE)) {
    const place = /\sid=["']([CLR][FH](?:EVEN|FIRST)?)["']/.exec(shape)?.[1];
    const id = /<v:imagedata\s[^>]*?\bo:relid=["']([^"']*)/.exec(shape)?.[1];
    const image = await readImage(parts, relations, id);
    const [height, width] = ['height', 'width'].map((name) => {
      const size = new RegExp(`["';\\s]${name}:([\\d.]+)pt`).exec(shape)?.[1];

      return size === undefined ? undefined : Number(size);
    });

    if (place && image) {
      pictures.set(place, { height, image, width });
    }
  }
  return pictures;
}
