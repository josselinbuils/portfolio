import {
  type CataloguePart,
  type PartValue,
} from '../../../types/CataloguePart';
import { capitalise } from '../../../utils/partsLibrary/partNames';

/** Something to choose among the sizes of a product. */
export type SizeList = {
  getValue: (part: CataloguePart) => PartValue | undefined;
  key: string;
  label: string;
};

const collator = new Intl.Collator('en', { numeric: true });
/** What tells about the file, or repeats the name. */
const HIDDEN_KEYS = /^model$|(?:Id|Modeled|Representation)$/;
/** With more values, several lists are easier to use than one. */
const MAX_VALUES = 30;
/** Often the whole name. */
const MODEL = 'model';
/** When no attribute is enough. */
const NAME = 'name';
/** Sums up the other ones. */
const SUMMARY = 'nominalSize';

/** The part with this value, and the other ones as close as they can be to those of the current part. */
export function changeSize(
  parts: CataloguePart[],
  lists: SizeList[],
  part: CataloguePart,
  key: string,
  text: string,
): CataloguePart {
  const index = lists.findIndex((list) => list.key === key);
  const candidates = getCandidates(parts, lists.slice(0, index), part).filter(
    (candidate) => String(lists[index].getValue(candidate)) === text,
  );

  return lists.slice(index + 1).reduce((others, { getValue }) => {
    const value = getValue(part);
    const same = others.filter((other) => getValue(other) === value);

    if (same.length > 0 || typeof value !== 'number') {
      return same.length > 0 ? same : others;
    }
    const getGap = (other: CataloguePart) =>
      Math.abs(Number(getValue(other)) - value);
    const gap = Math.min(...others.map(getGap));

    return others.filter((other) => getGap(other) === gap);
  }, candidates)[0];
}

/** Name and value of what the lists do not set. */
export function getPartFacts(
  { attributes }: CataloguePart,
  lists: SizeList[],
): string[][] {
  return Object.entries(attributes)
    .filter(
      ([key]) =>
        key !== SUMMARY &&
        !HIDDEN_KEYS.test(key) &&
        !lists.some((list) => list.key === key),
    )
    .map(([key, value]) => [
      getLabel(key),
      capitalise(
        formatValue(key, value).replaceAll(/(?<=[a-z])-(?=[a-z])/g, ' '),
      ),
    ]);
}

/** Such as "Bore 8 mm": what changes with the size, and is not in a list. */
export function getSizeDetails(
  parts: CataloguePart[],
  lists: SizeList[],
  part: CataloguePart,
): string {
  return Object.entries(part.attributes)
    .filter(
      ([key, value]) =>
        typeof value === 'number' &&
        /(?:In|Mm)$/.test(key) &&
        !lists.some((list) => list.key === key) &&
        countValues(parts, [createList(key)]) > 1,
    )
    .map(([key, value]) => `${getLabel(key)} ${formatValue(key, value)}`)
    .join(', ');
}

/** The fewest attributes that tell the parts of a product apart, then their names if this is not enough. */
export function getSizeLists(parts: CataloguePart[]): SizeList[] {
  const lists = [
    ...new Set(parts.flatMap(({ attributes }) => Object.keys(attributes))),
  ]
    .filter((key) => key !== SUMMARY)
    .map((key) => ({
      ...createList(key),
      count: countValues(parts, [createList(key)]),
    }))
    .filter(({ count }) => count > 1)
    .sort(
      (a, b) =>
        getRank(a, a.count, parts) - getRank(b, b.count, parts) ||
        a.count - b.count,
    );
  const single = lists.find(
    ({ count }) => count === parts.length && count <= MAX_VALUES,
  );
  const usefulLists = single
    ? [single]
    : lists.reduce<SizeList[]>(
        (result, list) =>
          countValues(parts, [...result, list]) > countValues(parts, result)
            ? [...result, list]
            : result,
        [],
      );
  // The last ones can make the first ones useless
  const chosenLists = usefulLists.reduce((result, list) => {
    const others = result.filter((other) => other !== list);

    return list.key !== 'thread' &&
      countValues(parts, others) === countValues(parts, result)
      ? others
      : result;
  }, usefulLists);

  if (countValues(parts, chosenLists) === parts.length) {
    return chosenLists;
  }
  const hasNames = new Set(parts.map(({ name }) => name)).size === parts.length;

  return [
    ...chosenLists,
    {
      getValue: ({ id, name }) => (hasNames ? name : id.replaceAll('_', ' ')),
      key: NAME,
      label: 'Model',
    },
  ];
}

/** Values that exist with the ones of the lists before. */
export function getSizeOptions(
  parts: CataloguePart[],
  lists: SizeList[],
  part: CataloguePart,
  { getValue, key }: SizeList,
): string[][] {
  const index = lists.findIndex((list) => list.key === key);
  const values = [
    ...new Set(getCandidates(parts, lists.slice(0, index), part).map(getValue)),
  ];

  // The fractions of an inch are already in order
  if (!values.some((value) => String(value).includes('/'))) {
    values.sort((a, b) =>
      typeof a === 'number' && typeof b === 'number'
        ? a - b
        : collator.compare(String(a), String(b)),
    );
  }
  const texts = values.map((value) => formatValue(key, value));
  const labels =
    key === NAME || key === MODEL ? removeCommonEnds(texts) : texts;

  return values.map((value, position) => [String(value), labels[position]]);
}

function countValues(parts: CataloguePart[], lists: SizeList[]): number {
  return new Set(
    parts.map((part) =>
      JSON.stringify(lists.map(({ getValue }) => getValue(part))),
    ),
  ).size;
}

function createList(key: string): SizeList {
  return {
    getValue: ({ attributes }) => attributes[key],
    key,
    label: getLabel(key),
  };
}

function formatValue(key: string, value: PartValue | undefined): string {
  if (value === undefined) {
    return 'Not given';
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (typeof value === 'number') {
    const text = value.toLocaleString('en', { maximumFractionDigits: 4 });
    const [unit] = /(?:Deg|In|Mm)$/.exec(key) ?? [''];

    return `${text}${{ '': '', Deg: '°', In: ' in', Mm: ' mm' }[unit]}`;
  }
  return value.replaceAll('_', ' ');
}

/** Parts that have the same values as this one. */
function getCandidates(
  parts: CataloguePart[],
  lists: SizeList[],
  part: CataloguePart,
): CataloguePart[] {
  return parts.filter((other) =>
    lists.every(({ getValue }) => getValue(other) === getValue(part)),
  );
}

/** From "outerDiameterMm" to "Outer diameter". */
function getLabel(key: string): string {
  return capitalise(
    key
      .replace(/(?:Deg|In|Mm)$/, '')
      .replaceAll(/([A-Z]|\d+)/g, ' $1')
      .toLowerCase(),
  );
}

/** A thread also sets the diameters, and a word says more than a size. */
function getRank(
  { getValue, key }: SizeList,
  count: number,
  parts: CataloguePart[],
): number {
  if (key === 'thread') {
    return 0;
  }
  if (parts.some((part) => typeof getValue(part) === 'string')) {
    return count <= MAX_VALUES ? 1 : 3;
  }
  return 2;
}

/** Leaves the words that make the texts different. */
function removeCommonEnds(texts: string[]): string[] {
  const words = texts.map((text) => text.split(' '));
  const [first] = words;
  const last = Math.min(...words.map(({ length }) => length)) - 1;
  let start = 0;
  let end = 0;

  while (start < last && words.every((list) => list[start] === first[start])) {
    start++;
  }
  while (
    end < last - start &&
    words.every((list) => list.at(-1 - end) === first.at(-1 - end))
  ) {
    end++;
  }
  return words.map((list) => list.slice(start, list.length - end).join(' '));
}
