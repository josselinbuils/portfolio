import { getAddress } from '../../formulas/addresses';
import { type FilePart, type OpenedFile } from '../../types/OpenedFile';
import { setChild, WORKSHEET_ELEMENTS } from './elements';
import { findMovedItems, findOrigins } from './movedItems';
import { type PartsEditor } from './PartsEditor';
import { type SheetWriting } from './placeSheets';
import { parseRanges } from './ranges';
import { createIdAttributes, readRelations } from './relations';
import { updateFormula } from './updateFormula';
import {
  editXml,
  findAll,
  getPrefixedAttribute,
  getXml,
  parseXml,
  serialize,
  type XmlNode,
} from './xml';
import { readPart } from './zip';

export type AttachmentsWriting = Pick<
  SheetWriting,
  'origin' | 'path' | 'sheet' | 'updates'
> & { editor: PartsEditor; file: OpenedFile };

/** A link over more cells is only given to the first one. */
const MAX_LINK_CELLS = 1000;

/** Cells that the app gives a link to. */
export function getLinkAddresses({ attributes }: XmlNode): {
  addresses: string[];
  isLarge: boolean;
} {
  const range = parseRanges(attributes.get('ref')).at(0);

  if (!range) {
    return { addresses: [], isLarge: false };
  }
  const { bottom, left, right, top } = range;
  const width = right - left + 1;
  const count = (bottom - top + 1) * width;
  const isLarge = count > MAX_LINK_CELLS;

  return {
    addresses: Array.from({ length: isLarge ? 1 : count }, (_, index) =>
      getAddress({
        column: left + (index % width),
        row: top + Math.floor(index / width),
      }),
    ),
    isLarge,
  };
}

/** Gives the source of a sheet, whose rows and columns have already moved, with its links where they are now. */
export async function writeLinks(
  source: string,
  { editor, file, origin, path, sheet, updates }: AttachmentsWriting,
): Promise<string> {
  const { added, removed } = findMovedItems(
    sheet.links,
    origin?.links,
    sheet.changes,
  );

  if (added.length === 0 && removed.size === 0) {
    return source;
  }
  const root = parseXml(source, 'sheetData');
  const name = `${root.prefix}hyperlink`;
  const origins = findOrigins(file.workbook.sheets, ({ links }) => links);
  /** Of the file, by sheet then by address. */
  const oldLinks = new Map<string, ReadonlyMap<string, XmlNode>>();
  /** By address of the page. */
  const newIds = new Map<string, string>();

  const kept = findAll(root, 'hyperlink').flatMap((node) => {
    const { addresses, isLarge } = getLinkAddresses(node);

    return isLarge || !addresses.some((address) => removed.has(address))
      ? [getXml(node)]
      : addresses
          .filter((address) => !removed.has(address))
          .map((address) => writeLink(node, address));
  });

  async function getIdAttributes(
    page: string,
  ): Promise<[name: string, value: string][]> {
    const id =
      newIds.get(page) ??
      (await editor.addRelation(path, 'hyperlink', page, true));
    newIds.set(page, id);

    return createIdAttributes(root, id);
  }

  async function readOldLinks(
    sheetId: string,
  ): Promise<ReadonlyMap<string, XmlNode>> {
    let links = oldLinks.get(sheetId);

    if (!links) {
      const sheetSource = await readPart(file.parts.get(sheetId) as FilePart);

      links = new Map(
        findAll(parseXml(sheetSource, 'sheetData'), 'hyperlink').flatMap(
          (node) =>
            getLinkAddresses(node).addresses.map((address) => [address, node]),
        ),
      );
      oldLinks.set(sheetId, links);
    }
    return links;
  }

  function writeLink(
    { attributes }: Pick<XmlNode, 'attributes'>,
    address: string,
    others: readonly (readonly [string, string | undefined])[] = [],
  ): string {
    return serialize(
      name,
      new Map<string, string | undefined>([
        // Each link has its own identifier
        ...[...attributes].filter(([key]) => !key.endsWith(':uid')),
        ['ref', address],
        ...others,
      ]),
      '',
    );
  }

  for (const [address, link] of added) {
    const from = origins.get(link);
    const node = from && (await readOldLinks(from.sheet.id)).get(from.address);

    if (!node) {
      // Copied from a document that is no longer open
      if (link.page !== '') {
        kept.push(
          writeLink(
            { attributes: new Map() },
            address,
            await getIdAttributes(link.page),
          ),
        );
      }
      continue;
    }
    const id = getPrefixedAttribute(node, 'id');
    const location = node.attributes.get('location');
    const others: [string, string | undefined][] = [
      [
        'location',
        location && updateFormula(location, updates, from.sheet.name),
      ],
    ];

    if (id !== undefined && from.sheet !== origin) {
      const { target = '' } =
        (await readRelations(file.parts, from.sheet.id)).find(
          (relation) => relation.id === id,
        ) ?? {};
      const [idName] =
        [...node.attributes].find(([, value]) => value === id) ?? [];

      others.push(
        [idName ?? '', undefined],
        ...(await getIdAttributes(target)),
      );
    }
    kept.push(writeLink(node, address, others));
  }

  return editXml(source, [
    setChild(
      root,
      WORKSHEET_ELEMENTS,
      'hyperlinks',
      kept.length === 0
        ? ''
        : serialize(`${root.prefix}hyperlinks`, [], kept.join('')),
    ),
  ]);
}
