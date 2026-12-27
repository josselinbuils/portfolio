import { type FilePart } from '../../types/OpenedFile';
import { parseXml, type XmlNode } from './xml';
import { readPart } from './zip';

export type Parts = ReadonlyMap<string, FilePart>;

export type Relation = {
  id: string;
  isExternal: boolean;
  /** Path of the part, or an address when it is external. */
  target: string;
  /** Last word of the type, such as worksheet. */
  type: string;
};

export const CONTENT_TYPES_PATH = '[Content_Types].xml';
export const CONTENT_TYPES_XMLNS =
  'http://schemas.openxmlformats.org/package/2006/content-types';
export const RELATIONS_XMLNS =
  'http://schemas.openxmlformats.org/package/2006/relationships';
/** Start of the types of the relations of a document. */
export const RELATION_TYPES =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** The attribute that gives a relation to an element, whose prefix can be missing in the part. */
export function createIdAttributes(
  { attributes }: XmlNode,
  id: string,
): [name: string, value: string][] {
  const [name] =
    [...attributes].find(
      ([key, value]) =>
        key.startsWith('xmlns:') && value.endsWith('/relationships'),
    ) ?? [];

  return name
    ? [[`${name.slice('xmlns:'.length)}:id`, id]]
    : [
        ['xmlns:r', RELATION_TYPES],
        ['r:id', id],
      ];
}

/** Paths ignore the case. */
export function findPath(
  parts: ReadonlyMap<string, unknown>,
  path: string,
): string | undefined {
  if (parts.has(path)) {
    return path;
  }
  const lowerCasePath = path.toLowerCase();

  return parts.keys().find((key) => key.toLowerCase() === lowerCasePath);
}

export function getRelationsPath(path: string): string {
  return path.replace(/([^/]*)$/, '_rels/$1.rels');
}

export function parseRelations(
  source: string,
  path: string,
  parts: ReadonlyMap<string, unknown>,
): Relation[] {
  return parseXml(source).children.map(({ attributes }) => {
    const isExternal = attributes.get('TargetMode') === 'External';
    const target = attributes.get('Target') ?? '';

    return {
      id: attributes.get('Id') ?? '',
      isExternal,
      target: isExternal ? target : resolvePath(parts, path, target),
      type: attributes.get('Type')?.split('/').at(-1) ?? '',
    };
  });
}

/** Of the content types, a part has its own one or the one of its extension. */
export function readContentTypes(root: XmlNode): (path: string) => string {
  const types = new Map(
    root.children.map(({ attributes }) => [
      (
        attributes.get('PartName')?.slice(1) ??
        `*.${attributes.get('Extension')}`
      ).toLowerCase(),
      attributes.get('ContentType') ?? '',
    ]),
  );

  return (path) =>
    types.get(path.toLowerCase()) ??
    types.get(`*.${path.split('.').at(-1)?.toLowerCase()}`) ??
    '';
}

/** Relations of a part, or of the file when the path is empty. */
export async function readRelations(
  parts: Parts,
  path: string,
): Promise<Relation[]> {
  const part = parts.get(findPath(parts, getRelationsPath(path)) ?? '');

  return part ? parseRelations(await readPart(part), path, parts) : [];
}

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function resolvePath(
  parts: ReadonlyMap<string, unknown>,
  source: string,
  target: string,
): string {
  const segments = target.startsWith('/') ? [] : source.split('/').slice(0, -1);

  target.split('/').forEach((segment) => {
    if (segment === '..') {
      segments.pop();
    } else if (segment !== '' && segment !== '.') {
      segments.push(segment);
    }
  });
  const path = segments.join('/');

  return findPath(parts, path) ?? findPath(parts, decodePath(path)) ?? path;
}
