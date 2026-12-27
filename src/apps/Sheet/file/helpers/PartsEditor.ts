import { type FilePart } from '../../types/OpenedFile';
import {
  CONTENT_TYPES_PATH,
  findPath,
  getRelationsPath,
  parseRelations,
  type Parts,
  readContentTypes,
  type Relation,
  RELATION_TYPES,
  RELATIONS_XMLNS,
} from './relations';
import {
  editXml,
  parseOpenRoot,
  parseXml,
  removeChildren,
  serialize,
  updateTag,
  XML_DECLARATION,
  type XmlNode,
} from './xml';
import { createPart, readPart } from './zip';

/** Relations whose parts are not copied, as several ones can use them. */
const SHARED_RELATIONS = new Set([
  'image',
  'media',
  'pivotCacheDefinition',
  'theme',
]);

/** Parts of a file, where only the ones that changed are written again. */
export class PartsEditor {
  private canHaveUnusedParts = false;
  /** The ones that changed are texts. */
  private readonly parts: Map<string, FilePart | string>;
  /** Of the parts that did not change, once read. */
  private readonly texts = new Map<string, string>();

  constructor(private readonly originalParts: Parts) {
    this.parts = new Map(originalParts);
  }

  async addPart(
    path: string,
    contentType: string,
    content: FilePart | string,
  ): Promise<void> {
    const root = parseOpenRoot(await this.read(CONTENT_TYPES_PATH));

    this.parts.set(path, content);
    this.parts.set(
      CONTENT_TYPES_PATH,
      appendChild(root, 'Override', [
        ['PartName', `/${path}`],
        ['ContentType', contentType],
      ]),
    );
  }

  /** Gives the id of the relation. The type is its last word, or all of it when it is not an ordinary one. */
  async addRelation(
    path: string,
    type: string,
    target: string,
    isExternal = false,
  ): Promise<string> {
    const relationsPath = this.findRelationsPath(path);
    const root = parseOpenRoot(
      this.has(relationsPath)
        ? await this.read(relationsPath)
        : `${XML_DECLARATION}<Relationships xmlns="${RELATIONS_XMLNS}"/>`,
    );
    const ids = root.children.map((node) => node.attributes.get('Id'));
    const folder = path.replace(/[^/]*$/, '');
    // The strict variant of the format has its own types.
    const [types = RELATION_TYPES] =
      /^http:\/\/purl\..*(?=\/)/.exec(
        root.children.at(0)?.attributes.get('Type') ?? '',
      ) ?? [];
    let index = root.children.length + 1;

    while (ids.includes(`rId${index}`)) {
      index++;
    }
    this.parts.set(
      relationsPath,
      appendChild(root, 'Relationship', [
        ['Id', `rId${index}`],
        ['Type', type.includes('/') ? type : `${types}/${type}`],
        [
          'Target',
          isExternal
            ? target
            : target.startsWith(folder)
              ? target.slice(folder.length)
              : `/${target}`,
        ],
        ...(isExternal ? [['TargetMode', 'External'] as const] : []),
      ]),
    );
    return `rId${index}`;
  }

  /**
   * Copies a part as it was in the file, with its own copy of the ones that it uses.
   * Gives the new paths by original path.
   */
  async copyPart(
    path: string,
    copies = new Map<string, string>(),
  ): Promise<Map<string, string>> {
    const part = this.originalParts.get(path) as FilePart;
    const newPath = this.getFreePath(path);
    const contentTypes = await this.read(CONTENT_TYPES_PATH);

    copies.set(path, newPath);
    await this.addPart(
      newPath,
      readContentTypes(parseXml(contentTypes))(path),
      part,
    );
    const relations = this.originalParts.get(this.findRelationsPath(path));

    if (!relations) {
      return copies;
    }
    const root = parseXml(await readPart(relations));
    const targets = parseRelations(root.source, path, this.originalParts);
    const edits = [];

    for (const [index, { isExternal, target, type }] of targets.entries()) {
      if (
        isExternal ||
        SHARED_RELATIONS.has(type) ||
        !this.originalParts.has(target)
      ) {
        continue;
      }
      if (!copies.has(target)) {
        await this.copyPart(target, copies);
      }
      const node = root.children[index];
      const name = copies.get(target)?.split('/').at(-1) ?? '';

      edits.push(
        updateTag(node, [
          ['Target', node.attributes.get('Target')?.replace(/[^/]*$/, name)],
        ]),
      );
    }
    this.parts.set(getRelationsPath(newPath), editXml(root.source, edits));

    return copies;
  }

  /** Same path with the first number that no part has. */
  getFreePath(path: string): string {
    const [, start, end] = /^(.*?)\d*(\.[^./]*)$/.exec(path) ?? ['', path, ''];
    const paths = new Set(this.getPaths().map((item) => item.toLowerCase()));
    let index = 1;

    while (paths.has(`${start}${index}${end}`.toLowerCase())) {
      index++;
    }
    return `${start}${index}${end}`;
  }

  async getParts(): Promise<Map<string, FilePart>> {
    const parts = new Map<string, FilePart>();

    if (this.canHaveUnusedParts) {
      await this.removeUnusedParts();
    }
    for (const [path, part] of this.parts) {
      parts.set(path, typeof part === 'string' ? await createPart(part) : part);
    }
    return parts;
  }

  getPaths(): string[] {
    return [...this.parts.keys()];
  }

  async getRelations(path: string): Promise<Relation[]> {
    const relationsPath = this.findRelationsPath(path);

    return this.has(relationsPath)
      ? parseRelations(await this.read(relationsPath), path, this.parts)
      : [];
  }

  has(path: string): boolean {
    return this.parts.has(path);
  }

  async read(path: string): Promise<string> {
    const part = this.parts.get(path) as FilePart | string;
    const text =
      typeof part === 'string'
        ? part
        : (this.texts.get(path) ?? (await readPart(part)));

    this.texts.set(path, text);

    return text;
  }

  /** The part is removed too, unless something else uses it. */
  async removeRelation(path: string, id: string): Promise<void> {
    const relationsPath = this.findRelationsPath(path);

    this.canHaveUnusedParts = true;
    this.parts.set(
      relationsPath,
      removeChildren(
        parseXml(await this.read(relationsPath)),
        ({ attributes }) => attributes.get('Id') === id,
      ),
    );
  }

  /** Leaves the part as it is if its text is the same. */
  write(path: string, text: string): void {
    if (text !== this.texts.get(path)) {
      this.parts.set(path, text);
    }
  }

  private findRelationsPath(path: string): string {
    const relationsPath = getRelationsPath(path);

    return findPath(this.parts, relationsPath) ?? relationsPath;
  }

  /** Paths in lowercase of the parts that the relations lead to. */
  private async getUsedPaths(): Promise<Set<string>> {
    const paths = new Set(['']);

    // The set grows while it is read.
    for (const path of paths) {
      (await this.getRelations(path))
        .filter(({ isExternal }) => !isExternal)
        .forEach(({ target }) => paths.add(target));
    }
    return new Set([...paths].map((path) => path.toLowerCase()));
  }

  private async removeUnusedParts(): Promise<void> {
    const previousPaths = await new PartsEditor(
      this.originalParts,
    ).getUsedPaths();
    const paths = await this.getUsedPaths();
    // What nothing used in the original file is kept.
    const isRemoved = (path: string): boolean => {
      const usedPath = path
        .replace(/_rels\/([^/]*)\.rels$/, '$1')
        .toLowerCase();

      return previousPaths.has(usedPath) && !paths.has(usedPath);
    };

    this.getPaths().forEach((path) => {
      if (isRemoved(path)) {
        this.parts.delete(path);
      }
    });
    this.parts.set(
      CONTENT_TYPES_PATH,
      removeChildren(
        parseXml(await this.read(CONTENT_TYPES_PATH)),
        ({ attributes }) =>
          isRemoved(attributes.get('PartName')?.slice(1) ?? ''),
      ),
    );
  }
}

function appendChild(
  root: XmlNode,
  name: string,
  attributes: (readonly [string, string])[],
): string {
  return editXml(root.source, [
    {
      end: root.contentEnd,
      start: root.contentEnd,
      text: serialize(root.prefix + name, attributes, ''),
    },
  ]);
}
