import { escapeXml } from '../../file/helpers/xml';
import { getFont } from '../../store/utils/text';
import {
  type HeaderPicture,
  type PrintSettings,
} from '../../types/PrintSettings';
import { type Theme } from '../../types/Theme';
import { PIXELS_PER_INCH, type PrintLayout } from './createLayout';
import { getPageKind } from './pageNumbers';
import {
  type HeaderFields,
  type HeaderRun,
  type HeaderStyle,
  readHeaderRuns,
} from './readHeaderRuns';
import { splitHeaderText } from './splitHeaderText';

export type HeaderContext = {
  defaultStyle: HeaderStyle;
  fields: Omit<HeaderFields, 'page'>;
  layout: PrintLayout;
  /** By place. */
  pictures: ReadonlyMap<string, PictureSource>;
  settings: PrintSettings;
  theme: Theme;
};

export type PictureSource = Omit<HeaderPicture, 'image'> & { url: string };

/** On both sides when they are not the ones of the cells, in inches. */
const SIDE_MARGIN = 0.7;
const SIDES = ['left', 'center', 'right'] as const;
/** Compared with the size of the other letters. */
const SCRIPT_SIZE = 0.65;

/** The pictures can be behind the cells, as a watermark. */
export const HEADER_CSS = `
foreignObject:has(img), foreignObject img { mix-blend-mode: multiply }
.header, .footer { display: grid; font-size: 0; height: 100% }
.footer { align-items: end }
.header div, .footer div { grid-area: 1 / 1; overflow-wrap: anywhere; white-space: pre-wrap }`;

/** What is around the cells of a page, in an SVG that has its size. */
export function createHeaderFooter(
  { defaultStyle, fields, layout, pictures, settings, theme }: HeaderContext,
  pageIndex: number,
): string {
  const { firstPageNumber, fit, headerFooter, margins } = settings;
  const { isAligned, isScaled, texts } = headerFooter;
  const page = firstPageNumber + pageIndex;
  const kind = getPageKind(headerFooter, pageIndex, page);
  const [left, right] = [margins.left, margins.right].map(
    (margin) => (isAligned ? margin : SIDE_MARGIN) * PIXELS_PER_INCH,
  );
  // The file does not know when the app makes the cells smaller by itself
  const hasScale = fit !== undefined || settings.scale !== undefined;
  const scale = isScaled && hasScale ? layout.scale : 1;

  return (['Header', 'Footer'] as const)
    .map((area) => {
      const text = texts[`${kind}${area}`];

      if (!text) {
        return '';
      }
      const className = area.toLowerCase() as 'footer' | 'header';
      const margin = margins[className] * PIXELS_PER_INCH;
      const parts = splitHeaderText(text.replaceAll(/\r\n?/g, '\n'));
      const content = SIDES.map((side) => {
        const place = `${side[0]}${area[0]}${kind === 'odd' ? '' : kind}`;
        const picture = pictures.get(place.toUpperCase());

        return `<div style="text-align: ${side}">${readHeaderRuns(
          parts[side],
          { ...fields, page },
          defaultStyle,
          theme,
        )
          .map((run) => createRun(run, scale, picture))
          .join('')}</div>`;
      }).join('');

      return `<foreignObject height="${layout.height - margin}" width="${layout.width - left - right}" x="${left}" y="${area === 'Header' ? margin : 0}"><div class="${className}">${content}</div></foreignObject>`;
    })
    .join('');
}

function createCss(
  properties: Record<string, false | number | string | undefined>,
): string {
  return Object.entries(properties)
    .map(([name, value]) => (value ? `${name}: ${value};` : ''))
    .join('');
}

function createRun(
  { style, text }: HeaderRun,
  scale: number,
  picture: PictureSource | undefined,
): string {
  const { color, isDoublyUnderlined, isStruck, isSubscript, isSuperscript } =
    style;

  if (text === undefined) {
    return picture
      ? `<img alt="" src="${picture.url}" style="${createCss({
          height: picture.height && `${picture.height * scale}pt`,
          width: picture.width && `${picture.width * scale}pt`,
        })}">`
      : '';
  }
  const isScript = isSubscript || isSuperscript;
  const decorations = [
    (isDoublyUnderlined || style.isUnderlined) && 'underline',
    isStruck && 'line-through',
    isDoublyUnderlined && 'double',
  ].filter(Boolean);

  return `<span style="${escapeXml(
    createCss({
      color,
      font: getFont({
        ...style,
        fontSize: style.fontSize * scale * (isScript ? SCRIPT_SIZE : 1),
      }),
      // After the font, which has its own one
      'line-height': '1.2',
      'text-decoration': decorations.join(' '),
      'vertical-align': isScript && (isSuperscript ? '0.5em' : '-0.25em'),
    }),
  )}">${escapeXml(text)}</span>`;
}
