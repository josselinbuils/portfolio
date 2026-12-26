import { type MinitelText } from '../../interfaces/MinitelText';
import { getLink } from './getLink';

/** Address in a text, without the punctuation that follows it. */
export const ADDRESS =
  /https?:\/\/(?:\([^\s()]*\)|[^\s()<>[\]"`\uE000])*(?:\([^\s()]*\)|[^\s()<>[\]"`\uE000.,:;!?'*])/g;

/** Stands for a part, by its index. */
const MARK = /\uE000(\d+)\uE000/;

type TextPart = Exclude<MinitelText[number], string>;

/** Puts the links and the pictures of a text aside while the rest is cleaned. */
export function createTextParts() {
  const parts: TextPart[] = [];

  /** Gives the mark to leave in the text. */
  function keep(part: TextPart): string {
    return `\uE000${parts.push(part) - 1}\uE000`;
  }

  return {
    /** Puts the parts back. */
    join: (text: string): MinitelText =>
      text
        .split(MARK)
        .map((piece, index) => (index % 2 ? parts[Number(piece)] : piece))
        .filter(Boolean),
    keep,
    /** By default, its label is the name of its site. */
    keepLink: (address: string, label?: string): string => {
      const link = getLink(address);

      return link
        ? keep({ label: label ?? link.site, url: link.url })
        : (label ?? address);
    },
  };
}
