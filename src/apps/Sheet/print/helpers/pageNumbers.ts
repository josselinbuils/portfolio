import { type HeaderFooter, type PageKind } from '../../types/PrintSettings';
import { joinHeaderText, splitHeaderText } from './splitHeaderText';

const PAGE_NUMBERS = 'Page &P of &N';

/** Texts of a page, from its rank and its number. */
export function getPageKind(
  { hasOwnEven, hasOwnFirst }: HeaderFooter,
  index: number,
  number: number,
): PageKind {
  return hasOwnFirst && index === 0
    ? 'first'
    : hasOwnEven && number % 2 === 0
      ? 'even'
      : 'odd';
}

/** Whether the numbers can be removed with `setPageNumbers`, unlike the ones that the file has elsewhere. */
export function getPageNumbers({
  texts,
}: HeaderFooter): 'added' | 'none' | 'other' {
  if (splitHeaderText(texts.oddFooter ?? '').center.endsWith(PAGE_NUMBERS)) {
    return 'added';
  }
  return [texts.oddFooter, texts.oddHeader].some((text) =>
    text?.replaceAll('&&', '').includes('&P'),
  )
    ? 'other'
    : 'none';
}

/** Adds the numbers at the bottom of the pages, under what is already there, or removes them. */
export function setPageNumbers(
  headerFooter: HeaderFooter,
  isShown: boolean,
): HeaderFooter {
  const { hasOwnEven, hasOwnFirst } = headerFooter;
  const texts = { ...headerFooter.texts };
  const kinds: PageKind[] = [
    'odd',
    ...(hasOwnEven ? (['even'] as const) : []),
    ...(hasOwnFirst ? (['first'] as const) : []),
  ];

  for (const kind of kinds) {
    const name = `${kind}Footer` as const;
    const parts = splitHeaderText(texts[name] ?? '');
    const center = parts.center.endsWith(PAGE_NUMBERS)
      ? parts.center.slice(0, -PAGE_NUMBERS.length).replace(/\n$/, '')
      : parts.center;

    texts[name] = joinHeaderText({
      ...parts,
      center: isShown ? `${center}${center && '\n'}${PAGE_NUMBERS}` : center,
    });
  }
  return { ...headerFooter, texts };
}
