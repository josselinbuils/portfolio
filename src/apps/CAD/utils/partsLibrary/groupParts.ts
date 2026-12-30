import { type CataloguePart } from '../../types/CataloguePart';
import { getProductName, getProductNote } from './partNames';

/** Parts that only differ by their size. */
export type Product = {
  key: string;
  name: string;
  note: string;
  /** The ones that suit the search the most. */
  parts: CataloguePart[];
};

/** The part of a standard has the name of the standard, the others the same name with other numbers. */
export function getProductKey({
  family,
  name,
  standard,
}: CataloguePart): string {
  return JSON.stringify([
    family,
    standard ?? name.toLowerCase().replaceAll(/#?\d+(?:[.,/]\d+)*/g, '#'),
  ]);
}

/** The catalogue also finds M30 for M3: what has the whole words comes first. */
export function groupParts(parts: CataloguePart[], query: string): Product[] {
  const words = (query.toLowerCase().match(/[a-z0-9.]+/g) ?? [])
    .filter((word) => word !== 'x')
    .map(
      (word) =>
        new RegExp(
          `(?<![a-z0-9.])${word.replaceAll('.', '\\.')}(?!\\d|\\.\\d)`,
        ),
    );
  const getScore = ({ attributes, id, name, standard }: CataloguePart) => {
    const text = [
      name,
      standard,
      id.replaceAll('_', ' '),
      ...Object.values(attributes),
    ]
      .join(' ')
      .toLowerCase();

    return words.filter((word) => word.test(text)).length;
  };

  return [...Map.groupBy(parts, getProductKey)]
    .map(([key, group]) => {
      const scores = group.map(getScore);
      const score = Math.max(...scores);
      const best = group.filter((_, index) => scores[index] === score);

      return {
        key,
        name: getProductName(best),
        note: getProductNote(best),
        parts: best,
        score,
      };
    })
    .toSorted((a, b) => b.score - a.score);
}
