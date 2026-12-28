import {
  type HeaderFooter,
  type HeaderFooterName,
} from '../../types/PrintSettings';
import {
  decodeText,
  encodeText,
  findChild,
  getText,
  isTrue,
  serialize,
  type XmlNode,
} from './xml';

/** In the order of the format. */
const NAMES: readonly HeaderFooterName[] = [
  'oddHeader',
  'oddFooter',
  'evenHeader',
  'evenFooter',
  'firstHeader',
  'firstFooter',
];

export function readHeaderFooter(node: undefined | XmlNode): HeaderFooter {
  const attributes = node?.attributes;

  return {
    hasOwnEven: isTrue(attributes?.get('differentOddEven')),
    hasOwnFirst: isTrue(attributes?.get('differentFirst')),
    isAligned: isTrue(attributes?.get('alignWithMargins') ?? '1'),
    isScaled: isTrue(attributes?.get('scaleWithDoc') ?? '1'),
    texts: Object.fromEntries(
      NAMES.flatMap((name) => {
        const text = decodeText(getText(findChild(node, name)));

        return text ? [[name, text]] : [];
      }),
    ),
  };
}

/** Only its texts can change. */
export function writeHeaderFooter(
  root: XmlNode,
  { texts }: HeaderFooter,
): string {
  const { prefix } = root;

  return serialize(
    `${prefix}headerFooter`,
    findChild(root, 'headerFooter')?.attributes ?? [],
    NAMES.map((name) => {
      const text = texts[name];

      return text
        ? serialize(
            prefix + name,
            /^\s|\s$/.test(text) ? [['xml:space', 'preserve']] : [],
            encodeText(text),
          )
        : '';
    }).join(''),
  );
}
