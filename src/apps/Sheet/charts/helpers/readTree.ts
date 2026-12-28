import { type Chart, type ChartFont, type ChartGroup } from '../types';
import { createTree, type TreeNode } from './createTree';
import { getLabelText, type LabelOptions } from './drawLabels';
import { getLook, type Look } from './looks';

export type Tree = {
  branches: readonly TreeNode[];
  /** Of the labels, undefined if there are none. */
  font?: ChartFont;
  getNodeLook: (node: TreeNode) => Look;
  /** Label of a node that holds no other one. */
  getNodeText: (node: TreeNode) => string;
};

/** Of the only series of a treemap or of a sunburst. */
export function readTree(
  chart: Chart,
  group: ChartGroup,
  options: Pick<LabelOptions, 'formatNumber' | 'read'>,
): Tree {
  const [series] = group.series;
  const { items: categories } = options.read(series.categories);
  const { items: values } = options.read(series.values);
  const branches = createTree(categories, values);
  const starts = new Map(branches.map(({ branch, index }) => [branch, index]));
  const data = {
    // Only with their closest name
    categories: categories.map(({ levels, ...item }) => ({
      ...item,
      text: levels?.findLast(Boolean) ?? item.text,
    })),
    series,
    sizes: [],
    spans: [],
  };

  return {
    branches,
    font: series.labels?.font,
    // The file has the color of a branch at its first value
    getNodeLook: ({ branch, index }) =>
      getLook(
        chart,
        group,
        { ...series, index: branch },
        series.points.has(index) ? index : starts.get(branch),
      ),
    getNodeText: ({ index }) =>
      getLabelText({ data, index, item: values[index] }, options)?.text ?? '',
  };
}
