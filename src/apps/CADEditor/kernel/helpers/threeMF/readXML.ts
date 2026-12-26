/** The ones of an element, without the prefixes of their names. */
export type Attributes = Partial<Record<string, string>>;

const ATTRIBUTE = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITIES: Partial<Record<string, string>> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  quot: '"',
};
const TAG =
  /<!--[^]*?-->|<!\[CDATA\[[^]*?\]\]>|<([\w:.-]+)((?:[^"'>]|"[^"]*"|'[^']*')*)>/g;

/**
 * Gives the elements in order, without the prefixes of their names. The kernel
 * runs in a worker, which has no DOMParser.
 */
export function readXML(
  xml: string,
  onElement: (name: string, attributes: Attributes) => void,
): void {
  for (const [, name, text] of xml.matchAll(TAG)) {
    if (name) {
      const attributes: Attributes = Object.fromEntries(
        [...text.matchAll(ATTRIBUTE)].map(
          ([, key, value = '', otherValue = '']) => [
            removePrefix(key),
            decodeText(value || otherValue),
          ],
        ),
      );
      onElement(removePrefix(name), attributes);
    }
  }
}

function decodeText(text: string): string {
  return text.replace(
    /&(?:#x([\dA-F]+)|#(\d+)|(\w+));/gi,
    (entity, hexadecimal?: string, decimal?: string, name?: string) => {
      if (name) {
        return ENTITIES[name] ?? entity;
      }
      const code = hexadecimal
        ? Number.parseInt(hexadecimal, 16)
        : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    },
  );
}

function removePrefix(name: string): string {
  return name.slice(name.indexOf(':') + 1);
}
