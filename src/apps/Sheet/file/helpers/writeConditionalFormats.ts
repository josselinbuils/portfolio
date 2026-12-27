import { getRuleFormula } from '../../formulas/getRuleFormula';
import { moveFormula } from '../../formulas/moveFormula';
import {
  type ConditionalFormat,
  type ScalePoint,
} from '../../types/ConditionalFormat';
import { type Range } from '../../types/Workbook';
import { setChild, WORKSHEET_ELEMENTS } from './elements';
import { readFormula, writeFormula } from './fileFormulas';
import { getRuleNodes } from './readConditionalFormats';
import {
  findOrigins,
  getNodeRanges,
  getRemovals,
  isRemoved,
  setNodeRanges,
  setText,
  toSqref,
} from './ruleNodes';
import { type RowsWriting } from './writeRows';
import { toFileColor } from './writeStyles';
import {
  editXml,
  encodeText,
  findAll,
  findChild,
  getText,
  serialize,
  updateTag,
  type XmlEdit,
  type XmlNode,
} from './xml';

type Attributes = Record<string, number | string | undefined>;

/** Rule of the file that is still there. */
type KeptRule = {
  edits: XmlEdit[];
  group: XmlNode;
  node: XmlNode;
  ranges: readonly Range[];
};

/** Extension that has what Excel added to the bars, and the one that leads to it from a rule. */
const BARS_URI = '{78C0D931-6437-407d-A8EE-F0AAD7539E65}';
const BAR_LINK_URI = '{B025F937-C7B1-47D3-B67F-A62EFF666E3E}';
const X14 = 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/main';
const XM = 'http://schemas.microsoft.com/office/excel/2006/main';

/** The rules that did not change stay as they were written. */
export function writeConditionalFormats(
  root: XmlNode,
  { changes, oldSheet, sheet, styles }: RowsWriting,
): XmlEdit[] {
  const origins = findOrigins(
    getRuleNodes(root),
    oldSheet.conditionalFormats,
    changes,
  );
  // The bars have another part of their rule in the extensions
  const details = new Map(
    findAll(root, 'cfRule')
      .filter(({ attributes }) => !attributes.has('priority'))
      .map((node) => [node.attributes.get('id') ?? '', node]),
  );
  const getDetails = (node: XmlNode): undefined | XmlNode =>
    details.get(getText(findAll(node, 'id').at(0)));
  const getStyleId = (style: object): number => {
    const { origin = -1 } =
      oldSheet.conditionalFormats.find(
        ({ rule }) => 'style' in rule && rule.style === style,
      ) ?? {};
    const id = origins.get(origin)?.node.attributes.get('dxfId');

    return id === undefined ? styles.addConditional(style) : Number(id);
  };
  const removedNodes = new Set(
    oldSheet.conditionalFormats.flatMap(
      ({ origin = -1 }) => origins.get(origin)?.node ?? [],
    ),
  );
  const edits: XmlEdit[] = [];
  const keptRules: KeptRule[] = [];
  const newRules: string[] = [];
  const newDetails: string[] = [];
  let lastPriority = 0;

  for (const format of sheet.conditionalFormats) {
    const { group, node } = origins.get(format.origin ?? -1) ?? {};
    const oldPriority = Number(node?.attributes.get('priority') ?? 0);
    const priority =
      oldPriority > lastPriority ? oldPriority : lastPriority + 1;
    lastPriority = priority;

    if (!node || !group) {
      const id =
        format.rule.type === 'dataBar'
          ? `{${crypto.randomUUID().toUpperCase()}}`
          : undefined;

      newRules.push(writeFormat(root, format, priority, getStyleId, id));

      if (id !== undefined) {
        newDetails.push(writeBarDetails(format, id));
      }
      continue;
    }
    removedNodes.delete(node);
    keptRules.push({
      edits: [
        ...(priority === oldPriority
          ? []
          : [updateTag(node, [['priority', priority]])]),
        ...getFormulaEdits(node, group, format),
      ],
      group,
      node,
      ranges: format.ranges,
    });
  }

  for (const node of removedNodes) {
    const nodeDetails = getDetails(node);

    if (nodeDetails) {
      removedNodes.add(nodeDetails);
    }
  }
  for (const [group, rules] of Map.groupBy(keptRules, (rule) => rule.group)) {
    const oldRanges = toSqref(getNodeRanges(group));
    const isWhole =
      new Set(rules.map(({ ranges }) => toSqref(ranges))).size === 1;

    for (const { edits: ruleEdits, node, ranges } of rules) {
      const isMoved = toSqref(ranges) !== oldRanges;
      const detailsGroup = findAll(root, 'conditionalFormatting').find(
        ({ children }) => children[0] === getDetails(node),
      );

      if (isMoved && detailsGroup) {
        edits.push(setNodeRanges(detailsGroup, ranges));
      }
      if (isMoved && !isWhole) {
        removedNodes.add(node);
        edits.push({
          end: group.end,
          start: group.end,
          text: copyGroup(group, node, ruleEdits, ranges),
        });
      } else {
        edits.push(...ruleEdits);
      }
    }
    if (isWhole && toSqref(rules[0].ranges) !== oldRanges) {
      edits.push(setNodeRanges(group, rules[0].ranges));
    }
  }
  edits.push(...getRemovals(root, removedNodes));

  if (newRules.length > 0) {
    const lastGroup = root.children.findLast(
      ({ name }) => name === 'conditionalFormatting',
    );
    const text = newRules.join('');

    edits.push(
      lastGroup
        ? { end: lastGroup.end, start: lastGroup.end, text }
        : setChild(root, WORKSHEET_ELEMENTS, 'conditionalFormatting', text),
    );
  }
  return newDetails.length > 0
    ? [...edits, addDetails(root, removedNodes, newDetails.join(''))]
    : edits;
}

/** Adds the details of some bars to the extensions of the sheet. */
function addDetails(
  root: XmlNode,
  removedNodes: ReadonlySet<XmlNode>,
  content: string,
): XmlEdit {
  const { prefix } = root;
  const list = findChild(root, 'extLst');
  const extension = list?.children.find(
    (node) =>
      node.attributes.get('uri') === BARS_URI && !isRemoved(node, removedNodes),
  );
  const groups = findChild(extension, 'conditionalFormattings');

  if (groups) {
    return { end: groups.contentEnd, start: groups.contentEnd, text: content };
  }
  const newExtension = serialize(
    `${prefix}ext`,
    [
      ['uri', BARS_URI],
      ['xmlns:x14', X14],
    ],
    serialize('x14:conditionalFormattings', [], content),
  );

  if (list && !isRemoved(list, removedNodes)) {
    // Excel wants this one before the others
    return {
      end: list.contentStart,
      start: list.contentStart,
      text: newExtension,
    };
  }
  const newList = serialize(`${prefix}extLst`, [], newExtension);

  return list
    ? { end: list.end, start: list.end, text: newList }
    : setChild(root, WORKSHEET_ELEMENTS, 'extLst', newList);
}

/** The same group with a single one of its rules, for other cells. */
function copyGroup(
  group: XmlNode,
  node: XmlNode,
  edits: readonly XmlEdit[],
  ranges: readonly Range[],
): string {
  const rule = editXml(node.source.slice(0, node.end), edits).slice(node.start);
  const rangesNode = findChild(group, 'sqref');
  const sqref = toSqref(ranges);

  return serialize(
    group.prefix + group.name,
    new Map([
      ...group.attributes,
      ...(rangesNode ? [] : [['sqref', sqref] as const]),
    ]),
    rule +
      (rangesNode
        ? serialize(rangesNode.prefix + rangesNode.name, [], sqref)
        : ''),
  );
}

/** The formulas are written for the first cell, and can follow cells that were moved. */
function getFormulaEdits(
  node: XmlNode,
  group: XmlNode,
  { ranges, rule }: ConditionalFormat,
): XmlEdit[] {
  const [{ left, top }] = ranges;
  const [oldRange] = getNodeRanges(group);
  const distance = { columns: left - oldRange.left, rows: top - oldRange.top };
  const points = 'points' in rule ? rule.points : [];
  const pointEdits = findAll(node, 'cfvo').flatMap((point, index) => {
    const { formula } = points.at(index) ?? {};
    const child = findChild(point, 'f');
    const oldText = child ? getText(child) : point.attributes.get('val');

    if (formula === undefined || formula === readFormula(oldText ?? '')) {
      return [];
    }
    return child
      ? setText(child, writeFormula(formula))
      : updateTag(point, [['val', writeFormula(formula)]]);
  });

  const formulaEdits = node.children
    .filter(({ name }) => name === 'f' || name === 'formula')
    .flatMap((child, index) => {
      const oldFormula = readFormula(getText(child));
      const formula =
        rule.type === 'comparison'
          ? rule.formulas[index]
          : rule.type === 'formula' && rule.label === undefined
            ? rule.formula
            : moveFormula(oldFormula, distance);

      return formula === oldFormula
        ? []
        : [setText(child, writeFormula(formula))];
    });

  return [...pointEdits, ...formulaEdits];
}

/** So that Excel starts the bars from zero, without any gradient, as they are shown here. */
function writeBarDetails(
  { ranges, rule }: ConditionalFormat,
  id: string,
): string {
  const color = toFileColor('color' in rule ? rule.color : '');
  const bar = serialize(
    'x14:dataBar',
    [
      ['minLength', 0],
      ['maxLength', 100],
      ['gradient', 0],
    ],
    [
      serialize('x14:cfvo', [['type', 'autoMin']], ''),
      serialize('x14:cfvo', [['type', 'autoMax']], ''),
      serialize('x14:negativeFillColor', [['rgb', color]], ''),
      serialize('x14:axisColor', [['rgb', 'FF000000']], ''),
    ].join(''),
  );

  return serialize(
    'x14:conditionalFormatting',
    [['xmlns:xm', XM]],
    serialize(
      'x14:cfRule',
      [
        ['type', 'dataBar'],
        ['id', id],
      ],
      bar,
    ) + serialize('xm:sqref', [], toSqref(ranges)),
  );
}

function writeFormat(
  root: XmlNode,
  format: ConditionalFormat,
  priority: number,
  getStyleId: (style: object) => number,
  detailsId: string | undefined,
): string {
  const { ranges, rule, stopsNext } = format;
  const write = (name: string, attributes: Attributes, content = ''): string =>
    serialize(root.prefix + name, Object.entries(attributes), content);
  const writePoints = (
    points: readonly (ScalePoint & { isExcluded?: boolean })[],
  ): string =>
    points
      .map(({ formula, isExcluded, type, value }) =>
        write('cfvo', {
          gte: isExcluded ? 0 : undefined,
          type: type === 'number' ? 'num' : type,
          val: formula === undefined ? value : writeFormula(formula),
        }),
      )
      .join('');
  const writeColor = (color: string): string =>
    write('color', { rgb: toFileColor(color) });
  const writeRule = (
    type: string,
    attributes: Attributes,
    content = '',
  ): string =>
    write(
      'conditionalFormatting',
      { sqref: toSqref(ranges) },
      write(
        'cfRule',
        {
          type,
          ...('style' in rule && { dxfId: getStyleId(rule.style) }),
          priority,
          stopIfTrue: stopsNext ? 1 : undefined,
          ...attributes,
        },
        content,
      ),
    );
  const writeFormulas = (...formulas: string[]): string =>
    formulas
      .map((formula) => write('formula', {}, encodeText(writeFormula(formula))))
      .join('');

  switch (rule.type) {
    case 'colorScale':
      return writeRule(
        'colorScale',
        {},
        write(
          'colorScale',
          {},
          writePoints(rule.points) +
            rule.points.map(({ color }) => writeColor(color)).join(''),
        ),
      );
    case 'comparison':
      return writeRule(
        'cellIs',
        { operator: rule.operator },
        writeFormulas(...rule.formulas),
      );
    case 'dataBar':
      return writeRule(
        'dataBar',
        {},
        write(
          'dataBar',
          { showValue: rule.hidesValue ? 0 : undefined },
          writePoints([{ type: 'min' }, { type: 'max' }]) +
            writeColor(rule.color),
        ) +
          write(
            'extLst',
            {},
            write(
              'ext',
              { uri: BAR_LINK_URI, 'xmlns:x14': X14 },
              serialize('x14:id', [], detailsId),
            ),
          ),
      );
    case 'duplicates':
      return writeRule(rule.isUnique ? 'uniqueValues' : 'duplicateValues', {});
    case 'formula':
      return writeRule('expression', {}, writeFormulas(rule.formula));
    case 'iconSet':
      return writeRule(
        'iconSet',
        {},
        write(
          'iconSet',
          {
            iconSet: rule.name,
            reverse: rule.isReversed ? 1 : undefined,
            showValue: rule.hidesValue ? 0 : undefined,
          },
          writePoints(rule.points),
        ),
      );
    case 'rank':
      return writeRule('top10', {
        bottom: rule.isBottom ? 1 : undefined,
        percent: rule.isPercent ? 1 : undefined,
        rank: rule.count,
      });
    case 'text':
      return writeRule(
        rule.operator,
        {
          operator:
            rule.operator === 'notContainsText' ? 'notContains' : rule.operator,
          text: rule.text,
        },
        writeFormulas(getRuleFormula(format) ?? ''),
      );
    // Such a rule always comes from the file
    case 'unknown':
      return '';
  }
}
