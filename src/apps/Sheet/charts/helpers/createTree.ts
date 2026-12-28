import { type ChartItem } from '../getReader';

/** A category that can hold other ones. */
export type TreeNode = {
  /** Rank of the first level that holds it. */
  branch: number;
  /** From the largest one. */
  children: readonly TreeNode[];
  /** Rank of its first value. */
  index: number;
  name: string;
  value: number;
};

/** With its children by name. */
type Draft = Omit<TreeNode, 'children'> & { children: Map<string, Draft> };

/** Groups values by the levels of their categories. An empty level is the same as the one of the previous value. */
export function createTree(
  categories: readonly ChartItem[],
  values: readonly ChartItem[],
): TreeNode[] {
  const branches: Draft['children'] = new Map();
  let path: string[] = [];

  values.forEach(({ value = 0 }, index) => {
    const names = getNames(categories.at(index), index);

    if (names.length === 0) {
      return;
    }
    path = names.map((name, level) => name || (path[level] ?? ''));

    if (value <= 0) {
      return;
    }
    let siblings = branches;
    let branch: number | undefined;

    for (const name of path) {
      let node = siblings.get(name);

      if (!node) {
        node = {
          branch: branch ?? branches.size,
          children: new Map(),
          index,
          name,
          value: 0,
        };
        siblings.set(name, node);
      }
      node.value += value;
      ({ branch, children: siblings } = node);
    }
  });
  return sortNodes(branches);
}

/** Without the empty levels at the end. */
function getNames(category: ChartItem | undefined, index: number): string[] {
  if (!category) {
    return [String(index + 1)];
  }
  const names = category.levels ?? [category.text];

  return names.slice(0, names.findLastIndex(Boolean) + 1);
}

function sortNodes(nodes: Draft['children']): TreeNode[] {
  return [...nodes.values()]
    .map((node) => ({ ...node, children: sortNodes(node.children) }))
    .toSorted((a, b) => b.value - a.value);
}
