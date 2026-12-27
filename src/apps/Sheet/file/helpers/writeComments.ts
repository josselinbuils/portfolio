import { createGUID } from '@/platform/utils/createGUID';

import { getAddress, parseAddress } from '../../formulas/addresses';
import { type CellComment, type Workbook } from '../../types/Workbook';
import { setChild, WORKSHEET_ELEMENTS } from './elements';
import { MAIN_XMLNS } from './emptyParts';
import { findMovedItems, findOrigins } from './movedItems';
import {
  addNoteShapes,
  EMPTY_NOTES_DRAWING,
  mapNoteShapes,
  moveNoteShape,
  NOTE_SHAPE,
} from './noteShapes';
import {
  createIdAttributes,
  type Parts,
  readRelations,
  type Relation,
} from './relations';
import { type AttachmentsWriting } from './writeLinks';
import {
  editXml,
  encodeText,
  escapeXml,
  findAll,
  findChild,
  getPrefixedAttribute,
  getText,
  getXml,
  parseOpenRoot,
  parseXml,
  removeChildren,
  serialize,
  XML_DECLARATION,
  type XmlEdit,
  type XmlNode,
} from './xml';
import { readPart } from './zip';

type NewComment = {
  address: string;
  messages: readonly OldElement[];
  note?: OldElement;
  text: string;
  /** Changes the identifiers that are in a text. */
  update: (text: string) => string;
};

/** What the file has about a comment. */
type OldComment = {
  /** Of the recent comments, which also have a note for the old versions. */
  messages?: OldElement[];
  note?: OldElement;
  /** Frame of the note. */
  shape?: string;
};

type OldElement = { author?: string; node: XmlNode; root: XmlNode };

/** Without path when it does not exist yet. */
type RelatedPart = { path?: string; source?: string };

const COMMENTS_ELEMENTS = ['authors', 'commentList', 'extLst'];
/** Attributes that identify a note, a message and what it mentions. */
const IDENTIFIERS = /\s(?:id|mentionId|\w+:uid)="(\{[^"]*\})"/g;
/** Belongs to the drawing of the sheet. */
const PICTURE_FILL = /<(\w+:)fill\b[^>]*:relid=[^>]*(?:\/>|>\s*<\/\1fill>)/;

/** Path, content type and relation of the parts of the comments. */
const FRAMES_PART = [
  'xl/drawings/vmlDrawing1.vml',
  'application/vnd.openxmlformats-officedocument.vmlDrawing',
  'vmlDrawing',
] as const;
const NOTES_PART = [
  'xl/comments1.xml',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml',
  'comments',
] as const;
const THREADS_PART = [
  'xl/threadedComments/threadedComment1.xml',
  'application/vnd.ms-excel.threadedcomments+xml',
  'http://schemas.microsoft.com/office/2017/10/relationships/threadedComment',
] as const;

/** Gives the source of a sheet, whose rows and columns have already moved, with its comments where they are now. */
export async function writeComments(
  source: string,
  {
    editor,
    file,
    origin,
    path,
    sheet,
    workbook,
  }: AttachmentsWriting & { workbook: Workbook },
): Promise<string> {
  const { added, removed } = findMovedItems(
    sheet.comments,
    origin?.comments,
    sheet.changes,
  );

  if (added.length === 0 && removed.size === 0) {
    return source;
  }
  const root = parseXml(source, 'sheetData');
  const drawing = findChild(root, 'legacyDrawing');
  const drawingId = drawing && getPrefixedAttribute(drawing, 'id');
  const relations = await editor.getRelations(path);
  const origins = findOrigins(file.workbook.sheets, ({ comments }) => comments);
  const oldSheets = new Map<string, ReadonlyMap<string, OldComment>>();
  const shapes: string[] = [];

  /** Undefined if the sheet has no such part. */
  async function readRelated(
    isRelated: (relation: Relation) => boolean,
  ): Promise<RelatedPart> {
    const target = relations.find(isRelated)?.target;

    return target !== undefined && editor.has(target)
      ? { path: target, source: await editor.read(target) }
      : {};
  }

  async function readOrigin(
    sheetId: string,
  ): Promise<ReadonlyMap<string, OldComment>> {
    const comments =
      oldSheets.get(sheetId) ?? (await readOldComments(file.parts, sheetId));
    oldSheets.set(sheetId, comments);

    return comments;
  }

  /** Gives the id of the relation when the part is a new one. */
  async function writeRelated(
    { path: target, source: content }: RelatedPart,
    [newPath, contentType, type]: readonly [string, string, string],
  ): Promise<string | undefined> {
    if (content === undefined) {
      return undefined;
    }
    if (target !== undefined) {
      editor.write(target, content);
      return undefined;
    }
    const freePath = editor.getFreePath(newPath);
    await editor.addPart(freePath, contentType, content);

    return editor.addRelation(path, type, freePath);
  }

  const notes = await readRelated(({ type }) => type === 'comments');
  const threads = await readRelated(({ type }) => type === 'threadedComment');
  const frames = await readRelated(({ id }) => id === drawingId);

  notes.source &&= removeComments(notes.source, removed);
  threads.source &&= removeComments(threads.source, removed);
  frames.source &&= mapNoteShapes(frames.source, (shape, position) =>
    removed.has(getAddress(position)) ? '' : shape,
  );

  const copied = findCopied(workbook);
  const newComments: NewComment[] = [];

  for (const [address, comment] of added) {
    const from = origins.get(comment);
    const old = from && (await readOrigin(from.sheet.id)).get(from.address);
    const { messages = [], note, shape = NOTE_SHAPE } = old ?? {};
    const movedShape = moveNoteShape(
      shape,
      parseAddress(address) ?? { column: 0, row: 0 },
    );

    shapes.push(
      from?.sheet === origin
        ? movedShape
        : movedShape.replace(PICTURE_FILL, ''),
    );
    newComments.push({
      address,
      messages,
      note,
      text: comment.text,
      update: createIdUpdate(
        copied.has(comment)
          ? [...(note ? [note] : []), ...messages].map(({ node }) => node)
          : [],
      ),
    });
  }
  if (newComments.length > 0) {
    notes.source = addNotes(notes.source, newComments);
    threads.source = addMessages(threads.source, newComments);
    frames.source = addNoteShapes(frames.source ?? EMPTY_NOTES_DRAWING, shapes);
  }
  await writeRelated(notes, NOTES_PART);
  await writeRelated(threads, THREADS_PART);
  const newDrawingId = await writeRelated(frames, FRAMES_PART);

  return newDrawingId === undefined
    ? source
    : editXml(source, [
        setChild(
          root,
          WORKSHEET_ELEMENTS,
          'legacyDrawing',
          serialize(
            `${root.prefix}legacyDrawing`,
            createIdAttributes(root, newDrawingId),
            '',
          ),
        ),
      ]);
}

function addMessages(
  source: string | undefined,
  comments: readonly NewComment[],
): string | undefined {
  const first = comments.flatMap(({ messages }) => messages).at(0);

  if (!first) {
    return source;
  }
  const root = parseOpenRoot(
    source ??
      XML_DECLARATION +
        serialize('ThreadedComments', first.root.attributes, ''),
  );

  return editXml(root.source, [
    {
      end: root.contentEnd,
      start: root.contentEnd,
      text: comments
        .flatMap(({ address, messages, update }) =>
          messages.map((message) =>
            update(copyElement(message, root, [['ref', address]])),
          ),
        )
        .join(''),
    },
  ]);
}

function addNotes(
  source: string | undefined,
  comments: readonly NewComment[],
): string {
  const model = comments.find(({ note }) => note)?.note?.root;
  const root = parseXml(
    source ??
      XML_DECLARATION +
        serialize(
          `${model?.prefix ?? ''}comments`,
          model?.attributes ?? [['xmlns', MAIN_XMLNS]],
          serialize(`${model?.prefix ?? ''}commentList`, [], ''),
        ),
  );
  const { prefix } = root;
  const authors = findChild(root, 'authors')?.children.map(getText) ?? [];

  const content = comments
    .map(({ address, note, text, update }) => {
      const author = update(note?.author ?? '');

      if (!authors.includes(author)) {
        authors.push(author);
      }
      const attributes = [
        ['ref', address],
        ['authorId', String(authors.indexOf(author))],
      ] as const;

      return note
        ? update(copyElement(note, root, attributes))
        : serialize(
            `${prefix}comment`,
            attributes,
            `<${prefix}text><${prefix}t xml:space="preserve">${encodeText(text)}</${prefix}t></${prefix}text>`,
          );
    })
    .join('');
  const setContent = (name: string, text: string): XmlEdit =>
    setChild(root, COMMENTS_ELEMENTS, name, serialize(prefix + name, [], text));

  return editXml(root.source, [
    setContent(
      'authors',
      authors
        .map((author) => serialize(`${prefix}author`, [], escapeXml(author)))
        .join(''),
    ),
    setContent(
      'commentList',
      getContent(findChild(root, 'commentList')) + content,
    ),
  ]);
}

/** An element of another part, with the names that the new one does not declare. */
function copyElement(
  { node, root: from }: OldElement,
  root: XmlNode,
  attributes: readonly (readonly [string, string])[],
): string {
  const content = getContent(node);
  const isDeclared = (name: string): boolean =>
    !name.includes(':') || root.attributes.has(`xmlns:${name.split(':')[0]}`);

  return serialize(
    node.prefix + node.name,
    new Map([
      ...[...from.attributes].filter(
        ([name, value]) =>
          (name === 'xmlns' ||
            (name.startsWith('xmlns:') &&
              (node.prefix + content).includes(
                `${name.slice('xmlns:'.length)}:`,
              ))) &&
          root.attributes.get(name) !== value,
      ),
      ...[...node.attributes].filter(([name]) => isDeclared(name)),
      ...attributes,
    ]),
    content,
  );
}

/** Gives new identifiers to a copy, as each comment has its own ones. */
function createIdUpdate(nodes: readonly XmlNode[]): (text: string) => string {
  const ids = new Map(
    nodes
      .flatMap((node) => [...getXml(node).matchAll(IDENTIFIERS)])
      .map(([, id]) => [id, `{${createGUID().toUpperCase()}}`]),
  );

  return (text) => text.replace(/\{[^{}]*\}/g, (id) => ids.get(id) ?? id);
}

/** The comments that are on several cells. */
function findCopied({ sheets }: Workbook): ReadonlySet<CellComment> {
  const comments = sheets.flatMap((sheet) => [...sheet.comments.values()]);
  const found = new Set<CellComment>();

  return new Set(
    comments.filter((comment) => {
      const isFound = found.has(comment);
      found.add(comment);

      return isFound;
    }),
  );
}

function getContent(node: undefined | XmlNode): string {
  return node ? node.source.slice(node.contentStart, node.contentEnd) : '';
}

/** Of a sheet of the file, by address. */
async function readOldComments(
  parts: Parts,
  sheetId: string,
): Promise<Map<string, OldComment>> {
  const comments = new Map<string, OldComment>();
  const add = (address = '', change: OldComment): void => {
    comments.set(address, { ...comments.get(address), ...change });
  };

  for (const { target, type } of await readRelations(parts, sheetId)) {
    const part = parts.get(target);

    if (part && type === 'vmlDrawing') {
      mapNoteShapes(await readPart(part), (shape, position) => {
        add(getAddress(position), { shape });

        return shape;
      });
    } else if (part && type === 'comments') {
      const root = parseXml(await readPart(part));
      const authors = findAll(root, 'author').map(getText);

      findAll(root, 'comment').forEach((node) => {
        const author = authors[Number(node.attributes.get('authorId'))];

        add(node.attributes.get('ref'), { note: { author, node, root } });
      });
    } else if (part && type === 'threadedComment') {
      const root = parseXml(await readPart(part));

      findAll(root, 'threadedComment').forEach((node) => {
        const address = node.attributes.get('ref');
        const { messages = [] } = comments.get(address ?? '') ?? {};

        add(address, { messages: [...messages, { node, root }] });
      });
    }
  }
  return comments;
}

function removeComments(
  source: string,
  addresses: ReadonlySet<string>,
): string {
  const root = parseXml(source);

  return removeChildren(
    findChild(root, 'commentList') ?? root,
    ({ attributes }) => addresses.has(attributes.get('ref') ?? ''),
  );
}
