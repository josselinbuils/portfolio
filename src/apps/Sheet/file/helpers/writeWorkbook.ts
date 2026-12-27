import { FILTER_NAME } from '../../store/utils/filters';
import {
  type DefinedName,
  type Sheet,
  type Workbook,
} from '../../types/Workbook';
import { setChild, WORKBOOK_ELEMENTS } from './elements';
import { writeFormula } from './fileFormulas';
import { type Relation } from './relations';
import {
  editXml,
  encodeText,
  findAll,
  findChild,
  getPrefixedAttribute,
  getXml,
  parseXml,
  serialize,
  updateTag,
  type XmlEdit,
  type XmlNode,
} from './xml';

type WorkbookWriting = {
  fileWorkbook: Workbook;
  /** Whether Excel has to calculate the formulas when it opens the file. */
  needsCalculation: boolean;
  relations: readonly Relation[];
  /** Part of each sheet, by its id. */
  sheetPaths: ReadonlyMap<string, string>;
  workbook: Workbook;
};

/** The source of the part that lists the sheets and the names, where only what changed is replaced. */
export function writeWorkbook(
  source: string,
  {
    fileWorkbook,
    needsCalculation,
    relations,
    sheetPaths,
    workbook,
  }: WorkbookWriting,
): string {
  const root = parseXml(source);
  const oldNodes = findChild(root, 'sheets')?.children ?? [];
  const getPath = (node: XmlNode): string =>
    relations.find(({ id }) => id === getPrefixedAttribute(node, 'id'))
      ?.target ?? '';
  const oldPaths = oldNodes.map(getPath);
  const paths = getOrderedPaths();
  const edits: XmlEdit[] = [];
  const set = (name: string, text: string): void => {
    edits.push(setChild(root, WORKBOOK_ELEMENTS, name, text));
  };

  function findOldSheet(path: string | undefined): Sheet | undefined {
    return fileWorkbook.sheets.find(({ id }) => id === path);
  }

  /** With the sheets that the app does not show, still after the same one. */
  function getOrderedPaths(): string[] {
    const knownPaths = new Set(fileWorkbook.sheets.map(({ id }) => id));
    const orderedPaths = workbook.sheets.map(
      ({ id }) => sheetPaths.get(id) ?? '',
    );

    oldPaths.forEach((path, index) => {
      if (!knownPaths.has(path)) {
        orderedPaths.splice(
          orderedPaths.indexOf(oldPaths[index - 1]) + 1,
          0,
          path,
        );
      }
    });
    return orderedPaths;
  }

  function isSameSheet({ id, isHidden, name }: Sheet): boolean {
    const oldSheet = findOldSheet(id);

    return name === oldSheet?.name && isHidden === oldSheet.isHidden;
  }

  function writeSheetNode(path: string): string {
    const node = oldNodes[oldPaths.indexOf(path)] as undefined | XmlNode;
    const sheet = workbook.sheets.find(({ id }) => sheetPaths.get(id) === path);

    if (node && (!sheet || isSameSheet(sheet))) {
      return getXml(node);
    }
    const attributes = new Map(
      node?.attributes ?? [
        // They can be declared by each sheet.
        ...firstAttributes.filter(([name]) => name.startsWith('xmlns')),
        ['name', ''],
        ['sheetId', String(nextSheetId++)],
        [
          idAttribute,
          relations.find(({ target }) => target === path)?.id ?? '',
        ],
      ],
    );
    attributes.set('name', sheet?.name ?? '');

    if (sheet?.isHidden !== findOldSheet(path)?.isHidden) {
      attributes.set('state', sheet?.isHidden ? 'hidden' : 'visible');
    }
    return serialize(`${root.prefix}sheet`, attributes, '');
  }

  const firstAttributes = [...oldNodes[0].attributes];
  const [idAttribute = 'r:id'] =
    firstAttributes.find(([name]) => name.endsWith(':id')) ?? [];
  let nextSheetId =
    Math.max(
      ...oldNodes.map(({ attributes }) => Number(attributes.get('sheetId'))),
    ) + 1;
  const hasSameOrder = paths.join('\n') === oldPaths.join('\n');

  if (!hasSameOrder || !workbook.sheets.every(isSameSheet)) {
    set(
      'sheets',
      serialize(`${root.prefix}sheets`, [], paths.map(writeSheetNode).join('')),
    );
    edits.push(...updateViews());
  }

  /** The views name the current sheet by its position. */
  function updateViews(): XmlEdit[] {
    const isShown = (path: string): boolean =>
      workbook.sheets.some(
        ({ id, isHidden }) => sheetPaths.get(id) === path && !isHidden,
      );

    return findAll(root, 'workbookView').map((view) => {
      const activePath =
        oldPaths[Number(view.attributes.get('activeTab') ?? 0)] ?? '';
      const path = isShown(activePath) ? activePath : paths.find(isShown);

      return updateTag(view, [
        ['activeTab', paths.indexOf(path ?? '') || undefined],
        ['firstSheet', undefined],
      ]);
    });
  }

  function writeNames(): string {
    const writtenNames = new Set<DefinedName>();
    const getPosition = (sheetId: string | undefined): number | undefined =>
      sheetId === undefined
        ? undefined
        : paths.indexOf(sheetPaths.get(sheetId) ?? '');

    const oldNames = findAll(root, 'definedName').map((node) => {
      const name = node.attributes.get('name') ?? '';
      const oldPosition = node.attributes.get('localSheetId');
      const oldPath =
        oldPosition === undefined ? undefined : oldPaths[Number(oldPosition)];
      const isSame = (item: DefinedName): boolean =>
        item.name === name && item.sheetId === oldPath;
      const oldItem = fileWorkbook.names.find(isSame);
      const item = workbook.names.find(isSame);

      if (oldItem && !item) {
        return '';
      }
      if (item) {
        writtenNames.add(item);
      }
      const position =
        oldPath === undefined ? undefined : paths.indexOf(oldPath);

      if (position === -1) {
        return '';
      }
      return serialize(
        root.prefix + node.name,
        new Map<string, number | string | undefined>([
          ...node.attributes,
          ['localSheetId', position],
        ]),
        item && item.formula !== oldItem?.formula
          ? encodeText(writeFormula(item.formula))
          : root.source.slice(node.contentStart, node.contentEnd),
      );
    });
    const newNames = workbook.names
      .filter(
        (item) => !writtenNames.has(item) && getPosition(item.sheetId) !== -1,
      )
      .map((item) =>
        serialize(
          `${root.prefix}definedName`,
          [
            ['name', item.name],
            ['localSheetId', getPosition(item.sheetId)],
            ['hidden', item.name === FILTER_NAME ? 1 : undefined],
          ],
          encodeText(writeFormula(item.formula)),
        ),
      );
    const content = [...oldNames, ...newNames].join('');

    return content && serialize(`${root.prefix}definedNames`, [], content);
  }

  if (workbook.names !== fileWorkbook.names || !hasSameOrder) {
    set('definedNames', writeNames());
  }
  if (needsCalculation) {
    const attributes = findChild(root, 'calcPr')?.attributes ?? [];

    set(
      'calcPr',
      serialize(
        `${root.prefix}calcPr`,
        new Map<string, string>([...attributes, ['fullCalcOnLoad', '1']]),
        '',
      ),
    );
  }
  return editXml(source, edits);
}
