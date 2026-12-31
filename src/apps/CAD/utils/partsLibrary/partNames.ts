import { type CataloguePart } from '../../types/CataloguePart';

const ACRONYMS = /\b(?:gpio|led|pcb|sbc|smd|usb)\b/g;

export function capitalise(text: string): string {
  const words = text
    .replaceAll('_', ' ')
    .replaceAll(ACRONYMS, (acronym) => acronym.toUpperCase());

  return /^[a-z]+\b/.test(words)
    ? words[0].toUpperCase() + words.slice(1)
    : words;
}

/** Such as "ISO 4762 M3 × 12", or its whole name without a standard that has a number. */
export function getPartName({
  attributes: { nominalSize },
  name,
  standard,
}: CataloguePart): string {
  return standard && /\d$/.test(standard) && nominalSize
    ? `${standard} ${formatSize(String(nominalSize))}`
    : capitalise(name);
}

/** What the sizes of a product have in common in their names. */
export function getProductName(parts: CataloguePart[]): string {
  const titles = parts.map((part) => getTitle(part).split(' '));
  const [first] = titles;
  // Such as the one of BK8 and BK10
  const [prefix] = /^[a-z]{2,}(?=\d)/i.exec(first[0]) ?? [];
  const words = first.flatMap((word, index) => {
    if (titles.every((title) => title.includes(word))) {
      return word;
    }
    return index === 0 &&
      prefix &&
      titles.every(([other]) => other.startsWith(prefix))
      ? prefix.toUpperCase()
      : [];
  });
  const name =
    parts.length > 1
      ? words
          .filter(
            (word, index) =>
              !/^(?:in|mm|x)\W*$|=$/i.test(word) ||
              (/\d$/.test(words[index - 1]) &&
                (word !== 'x' || /^\d/.test(words[index + 1]))),
          )
          .join(' ')
      : first.join(' ');
  // Rather than "Vertical", or "P2.54mm"
  const hasMeaning =
    /\b[a-z]{2,}\b.*\b[a-z]{2,}\b/i.test(name) ||
    (words.length > 1 && words[0] === first[0]);

  return capitalise(
    trim(hasMeaning ? name : first.join(' ')).replace(
      /,(?: body| length)+$/,
      '',
    ),
  );
}

/** Beside the name of a product: its standard or who makes it, then its size or how many there are. */
export function getProductNote(parts: CataloguePart[]): string {
  const [{ attributes, family, standard }] = parts;
  const { manufacturer, nominalSize } = attributes;
  const size =
    parts.length > 1
      ? `${parts.length} sizes`
      : nominalSize && formatSize(String(nominalSize));

  return (
    [standard ?? manufacturer, size].filter(Boolean).join(' · ') ||
    capitalise(family.replaceAll('-', ' '))
  );
}

function formatSize(size: string): string {
  return size
    .replaceAll(/(\d)\s*x\s*(?=\d)/gi, '$1 × ')
    .replace(/^(M\d.*) mm$/, '$1');
}

/** Its name without its standard nor its size. */
function getTitle({ attributes, name, standard }: CataloguePart): string {
  const title = trim(
    name
      .replace(standard ?? '', '')
      .replace(String(attributes.nominalSize), ''),
  );
  return /[a-z]{3}/i.test(title) ? title : name;
}

function trim(text: string): string {
  return text
    .replaceAll(/(?:\s*,){2,}/g, ',')
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/^[\s,/]+|[\s,/]+$/g, '');
}
