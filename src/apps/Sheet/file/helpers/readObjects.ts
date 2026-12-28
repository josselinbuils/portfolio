import { type FilePart } from '../../types/OpenedFile';
import {
  type ObjectEdge,
  type ObjectSpan,
  type SheetChart,
  type SheetObject,
} from '../../types/Workbook';
import { type Parts, readRelations, type Relation } from './relations';
import { toDrawingPixels } from './units';
import {
  findAll,
  findChild,
  getPrefixedAttribute,
  getText,
  parseXml,
  type XmlNode,
} from './xml';
import { inflatePart, readPart } from './zip';

/** The ones that all the browsers show. */
const IMAGE_TYPES: Record<string, string> = {
  bmp: 'image/bmp',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
};

const ANCHORS = ['absoluteAnchor', 'oneCellAnchor', 'twoCellAnchor'];
/** The second one is for the kinds that came with Excel 2016. */
const CHART_RELATIONS = ['chart', 'chartEx'];

/** In the order of the file: the id of an object is its rank. */
export function getAnchors(drawing: XmlNode): XmlNode[] {
  return ANCHORS.flatMap((name) => findAll(drawing, name)).sort(
    (first, second) => first.start - second.start,
  );
}

/** Relation to the part of the chart that an anchor holds, if any. */
export function getChartId(anchor: XmlNode): string | undefined {
  const frame = getContents(anchor).find(({ name }) => name === 'graphicFrame');
  const chart = frame && findAll(frame, 'chart').at(0);

  return chart && getPrefixedAttribute(chart, 'id');
}

/** Place of an object, whose size is given in one of the kinds of anchors and its last corner in another. */
export function readAnchor(
  anchor: XmlNode,
): Pick<SheetObject, 'behavior' | 'columns' | 'rows'> {
  const position = findChild(anchor, 'pos')?.attributes;
  const size = findChild(anchor, 'ext')?.attributes;
  const from = findChild(anchor, 'from');
  const to = findChild(anchor, 'to');
  const getSpan = (
    name: string,
    positionName: string,
    sizeName: string,
  ): ObjectSpan => {
    const readEdge = (corner: XmlNode): ObjectEdge => ({
      index: Number(getText(findChild(corner, name))) || 0,
      offset: toDrawingPixels(
        Number(getText(findChild(corner, `${name}Off`))) || 0,
      ),
    });
    const start = from
      ? readEdge(from)
      : {
          index: 0,
          offset: toDrawingPixels(Number(position?.get(positionName) ?? 0)),
        };

    return {
      end: to
        ? readEdge(to)
        : {
            ...start,
            offset:
              start.offset + toDrawingPixels(Number(size?.get(sizeName) ?? 0)),
          },
      start,
    };
  };
  const behavior = anchor.attributes.get('editAs');

  return {
    behavior:
      position || behavior === 'absolute'
        ? 'absolute'
        : behavior === 'oneCell' || !to
          ? 'oneCell'
          : 'twoCell',
    columns: getSpan('col', 'x', 'cx'),
    rows: getSpan('row', 'y', 'cy'),
  };
}

/** Nothing for the kinds of pictures that the browsers cannot show. */
export async function readImage(
  parts: Parts,
  relations: readonly Relation[],
  id: string | undefined,
): Promise<Blob | undefined> {
  const target = relations.find((relation) => relation.id === id)?.target;
  const type = IMAGE_TYPES[target?.split('.').at(-1)?.toLowerCase() ?? ''] as
    string | undefined;
  const part = parts.get(target ?? '');

  return part && type
    ? new Blob([await inflatePart(part)], { type })
    : undefined;
}

export async function readObjects(
  parts: Parts,
  path: string,
): Promise<SheetObject[]> {
  const root = parseXml(await readPart(parts.get(path) as FilePart));
  const relations = await readRelations(parts, path);

  const readChart = async (
    anchor: XmlNode,
  ): Promise<SheetChart | undefined> => {
    const id = getChartId(anchor);
    const { target = '', type } =
      relations.find((relation) => relation.id === id) ?? {};
    const part = CHART_RELATIONS.includes(type ?? '')
      ? parts.get(target)
      : undefined;

    try {
      return part && { source: await readPart(part) };
    } catch {
      // A damaged chart does not prevent from reading the cells
      return undefined;
    }
  };

  const readPicture = (picture: XmlNode): Promise<Blob | undefined> => {
    const blip = findAll(picture, 'blip').at(0);

    return readImage(
      parts,
      relations,
      blip && getPrefixedAttribute(blip, 'embed'),
    );
  };

  return Promise.all(
    getAnchors(root).map(async (anchor, index): Promise<SheetObject> => {
      const chart = await readChart(anchor);
      const picture = getContents(anchor).find(({ name }) => name === 'pic');
      const image = picture && (await readPicture(picture));
      const kind =
        findAll(anchor, 'chart').length > 0
          ? ('chart' as const)
          : ('other' as const);

      const text = getContents(anchor)
        .flatMap((content) => findAll(content, 'txBody'))
        .flatMap((body) => findAll(body, 'p'))
        .map((line) => findAll(line, 't').map(getText).join(''))
        .join('\n')
        .trim();

      return {
        ...readAnchor(anchor),
        ...(chart && { chart }),
        id: String(index),
        kind: picture ? 'picture' : kind,
        ...(image && { image }),
        ...(text && { text }),
      };
    }),
  );
}

/** What an anchor holds, which can be in the alternatives of a recent version of the format. */
function getContents(anchor: XmlNode): XmlNode[] {
  return anchor.children.flatMap((child) =>
    child.name === 'AlternateContent'
      ? (child.children.at(0)?.children ?? [])
      : [child],
  );
}
