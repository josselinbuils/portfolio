import { createDamagedError } from './zip';

export type XmlEdit = { end: number; start: number; text: string };

/** An element, with its position in the source so that it can be patched there. */
export type XmlNode = {
  /** With the prefixes of their names. */
  attributes: ReadonlyMap<string, string>;
  children: XmlNode[];
  contentEnd: number;
  contentStart: number;
  end: number;
  /** Without its prefix. */
  name: string;
  /** With its colon, or empty. */
  prefix: string;
  source: string;
  start: number;
};

export const XML_DECLARATION =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  quot: '"',
};
const ESCAPES: Record<string, string> = {
  '"': '&quot;',
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
};

const QUOTE = 34;
const SINGLE_QUOTE = 39;
const SLASH = 47;
const EQUALS = 61;
const TAG_END = 62;
const SPACE = 32;

export function decodeText(text: string): string {
  return text.includes('_x')
    ? text.replace(/_x([\da-f]{4})_/gi, (_, code: string) =>
        String.fromCharCode(Number.parseInt(code, 16)),
      )
    : text;
}

export function editXml(source: string, edits: readonly XmlEdit[]): string {
  const pieces: string[] = [];
  let position = 0;

  [...edits]
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .forEach(({ end, start, text }) => {
      pieces.push(source.slice(position, start), text);
      position = end;
    });
  pieces.push(source.slice(position));

  return pieces.join('');
}

/** Encodes what XML refuses the way Excel does: _x0007_. */
export function encodeCharacters(text: string): string {
  return text
    .replace(/_(?=x[\da-f]{4}_)/gi, '_x005F_')
    .replace(
      /(?![\t\n])\p{Cc}|\p{Cs}|[\ufffe\uffff]/gu,
      (character) =>
        `_x${character.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}_`,
    );
}

export function encodeText(text: string): string {
  return escapeXml(encodeCharacters(text));
}

export function escapeXml(text: string): string {
  return text.replace(/["&<>]/g, (character) => ESCAPES[character]);
}

export function findAll(node: XmlNode, name: string): XmlNode[] {
  return node.children.flatMap((child) => [
    ...(child.name === name ? [child] : []),
    ...findAll(child, name),
  ]);
}

export function findChild(
  node: undefined | XmlNode,
  name: string,
): undefined | XmlNode {
  return node?.children.find((child) => child.name === name);
}

/** Position of the > that closes a tag, whatever its attributes contain. */
export function findTagEnd(source: string, start: number): number {
  for (let index = start; index < source.length; index++) {
    const code = source.charCodeAt(index);

    if (code === TAG_END) {
      return index;
    }
    if (code === QUOTE || code === SINGLE_QUOTE) {
      index = source.indexOf(code === QUOTE ? '"' : "'", index + 1);

      if (index === -1) {
        break;
      }
    }
  }
  throw createDamagedError();
}

/** Attribute whose prefix depends on the file, such as r:id. */
export function getPrefixedAttribute(
  node: XmlNode,
  name: string,
): string | undefined {
  return [...node.attributes].find(([key]) => key.endsWith(`:${name}`))?.[1];
}

/** Text of an element without child. */
export function getText(node: undefined | XmlNode): string {
  return node
    ? unescapeXml(node.source.slice(node.contentStart, node.contentEnd))
    : '';
}

export function getXml(node: XmlNode): string {
  return node.source.slice(node.start, node.end);
}

export function isTrue(value: string | undefined): boolean {
  return value === '1' || value === 'true';
}

/** Content of an element whose children are replaced, or removed when there is nothing instead. */
export function mapChildren(
  { children, contentEnd, contentStart, source }: XmlNode,
  replace: (child: XmlNode) => string | undefined,
): string {
  const pieces: string[] = [];
  let position = contentStart;

  children.forEach((child) => {
    pieces.push(source.slice(position, child.start), replace(child) ?? '');
    position = child.end;
  });
  pieces.push(source.slice(position, contentEnd));

  return pieces.join('');
}

export function parseAttributes(
  source: string,
  start: number,
  end: number,
): Map<string, string> {
  const attributes = new Map<string, string>();
  let position = start;

  for (;;) {
    while (position < end && source.charCodeAt(position) <= SPACE) {
      position++;
    }
    const nameStart = position;

    while (position < end && isNameCode(source.charCodeAt(position))) {
      position++;
    }
    if (position === nameStart) {
      return attributes;
    }
    const name = source.slice(nameStart, position);
    const quote = source.indexOf('=', position) + 1;
    let valueStart = quote;

    while (source.charCodeAt(valueStart) <= SPACE) {
      valueStart++;
    }
    const valueEnd = source.indexOf(source[valueStart], valueStart + 1);

    if (quote === 0 || valueEnd === -1 || valueEnd >= end) {
      throw createDamagedError();
    }
    attributes.set(name, unescapeXml(source.slice(valueStart + 1, valueEnd)));
    position = valueEnd + 1;
  }
}

/** The root, that can receive children even if it was written as <name/>. */
export function parseOpenRoot(source: string): XmlNode {
  const root = parseXml(source);
  const { attributes, contentStart, end, prefix, start } = root;
  const name = prefix + root.name;

  return contentStart === end
    ? parseXml(
        `${source.slice(0, start)}${serialize(name, attributes)}</${name}>`,
      )
    : root;
}

/** The content of the elements named `skippedName` is not read. */
export function parseXml(source: string, skippedName?: string): XmlNode {
  const root = createNode(source, '', 0, 0);
  const ancestors: XmlNode[] = [root];
  let position = 0;

  for (;;) {
    const start = source.indexOf('<', position);

    if (start === -1) {
      break;
    }
    if (source.startsWith('<!--', start)) {
      position = skipTo(source, '-->', start);
      continue;
    }
    if (source.startsWith('<![CDATA[', start)) {
      position = skipTo(source, ']]>', start);
      continue;
    }
    const end = findTagEnd(source, start) + 1;
    const second = source[start + 1];

    if (second === '/') {
      const node = ancestors.pop() as XmlNode;

      if (ancestors.length === 0) {
        throw createDamagedError();
      }
      node.contentEnd = start;
      node.end = end;
    } else if (second !== '?' && second !== '!') {
      const isEmpty = source.charCodeAt(end - 2) === SLASH;
      const tagEnd = isEmpty ? end - 2 : end - 1;
      let nameEnd = start + 1;

      while (nameEnd < tagEnd && isNameCode(source.charCodeAt(nameEnd))) {
        nameEnd++;
      }
      const node = createNode(
        source,
        source.slice(start + 1, nameEnd),
        start,
        end,
      );
      node.attributes = parseAttributes(source, nameEnd, tagEnd);
      ancestors[ancestors.length - 1].children.push(node);

      if (!isEmpty) {
        if (node.name === skippedName) {
          node.contentEnd = source.indexOf(`</${node.prefix}${node.name}`, end);
          node.end = skipTo(source, '>', node.contentEnd);
        } else {
          ancestors.push(node);
        }
      }
      position = node.end;
      continue;
    }
    position = end;
  }

  if (ancestors.length !== 1 || root.children.length === 0) {
    throw createDamagedError();
  }
  return root.children[0];
}

/** The source without some children of an element. */
export function removeChildren(
  node: XmlNode,
  isRemoved: (child: XmlNode) => boolean,
): string {
  const { contentEnd, contentStart, source } = node;

  return (
    source.slice(0, contentStart) +
    mapChildren(node, (child) =>
      isRemoved(child) ? undefined : getXml(child),
    ) +
    source.slice(contentEnd)
  );
}

/** Start tag, or the whole element when `content` is given. */
export function serialize(
  name: string,
  attributes: Iterable<readonly [string, number | string | undefined]>,
  content?: string,
): string {
  let tag = `<${name}`;

  for (const [key, value] of attributes) {
    if (value !== undefined) {
      tag += ` ${key}="${escapeXml(String(value)).replace(/[\n\r\t]/g, (character) => `&#${character.charCodeAt(0)};`)}"`;
    }
  }
  if (content === undefined) {
    return `${tag}>`;
  }
  return content === '' ? `${tag}/>` : `${tag}>${content}</${name}>`;
}

export function unescapeXml(text: string): string {
  let result = text;

  if (result.includes('\r')) {
    result = result.replace(/\r\n?/g, '\n');
  }
  if (result.includes('<![CDATA[')) {
    return result
      .split(/(<!\[CDATA\[.*?\]\]>)/s)
      .map((piece) =>
        piece.startsWith('<![CDATA[') ? piece.slice(9, -3) : unescapeXml(piece),
      )
      .join('');
  }
  return result.includes('&')
    ? result.replace(
        /&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi,
        (
          match,
          hexadecimal: string | undefined,
          decimal: string | undefined,
          name: string,
        ) => {
          if (name) {
            return ENTITIES[name] ?? match;
          }
          const code = hexadecimal
            ? Number.parseInt(hexadecimal, 16)
            : Number(decimal);

          return code <= 0x10ffff ? String.fromCodePoint(code) : match;
        },
      )
    : result;
}

/** Same element with other attributes, removed when they are undefined. */
export function updateTag(
  node: XmlNode,
  attributes: Iterable<readonly [string, number | string | undefined]>,
): XmlEdit {
  const isEmpty = node.contentStart === node.end;
  const tag = serialize(
    node.prefix + node.name,
    new Map<string, number | string | undefined>([
      ...node.attributes,
      ...attributes,
    ]),
  );

  return {
    end: node.contentStart,
    start: node.start,
    text: isEmpty ? `${tag.slice(0, -1)}/>` : tag,
  };
}

/** Changes an escaped text, which stays as it was written if the result is the same. */
export function updateText(
  xml: string,
  update: (text: string) => string,
): string {
  const text = unescapeXml(xml);
  const newText = update(text);

  return newText === text ? xml : escapeXml(newText);
}

function createNode(
  source: string,
  fullName: string,
  start: number,
  end: number,
): XmlNode {
  const nameStart = fullName.indexOf(':') + 1;

  return {
    attributes: new Map(),
    children: [],
    contentEnd: end,
    contentStart: end,
    end,
    name: fullName.slice(nameStart),
    prefix: fullName.slice(0, nameStart),
    source,
    start,
  };
}

function isNameCode(code: number): boolean {
  return code > SPACE && code !== EQUALS && code !== SLASH && code !== TAG_END;
}

function skipTo(source: string, text: string, start: number): number {
  const index = start === -1 ? -1 : source.indexOf(text, start);

  if (index === -1) {
    throw createDamagedError();
  }
  return index + text.length;
}
