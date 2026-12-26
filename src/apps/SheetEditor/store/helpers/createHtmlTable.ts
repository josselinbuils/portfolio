import { type Border, type CellStyle } from '../../types/CellStyle';
import { type Range, type Sheet, type Workbook } from '../../types/Workbook';
import { getDisplay } from '../getDisplay';
import { getCell, getStyleIndex } from '../utils/cells';
import { findMerge } from '../utils/ranges';

/** Table that the other spreadsheet apps can paste with its styles. */
export function createHtmlTable(
  workbook: Workbook,
  sheet: Sheet,
  { bottom, left, right, top }: Range,
): string {
  const columns: string[] = [];
  const rows: string[] = [];

  for (let column = left; column <= right; column++) {
    const width = sheet.columns.get(column)?.width ?? sheet.defaultColumnWidth;
    columns.push(`<col width="${Math.round(width)}">`);
  }
  for (let row = top; row <= bottom; row++) {
    const cells: string[] = [];

    for (let column = left; column <= right; column++) {
      const position = { column, row };
      const merge = findMerge(sheet.merges, position);

      if (merge && (merge.left !== column || merge.top !== row)) {
        continue;
      }
      const style = workbook.styles[getStyleIndex(sheet, position)];
      const { text, value } = getDisplay(workbook, sheet, position);
      const attributes = [
        merge && `colspan="${merge.right - column + 1}"`,
        merge && `rowspan="${merge.bottom - row + 1}"`,
        typeof value === 'number' && `x:num="${value}"`,
        (getCell(sheet, position) || value !== undefined) &&
          `style="${escapeHtml(getCss(style))}"`,
      ];

      cells.push(
        `<td ${attributes.filter(Boolean).join(' ')}>${escapeHtml(text).replaceAll('\n', '<br>')}</td>`,
      );
    }
    rows.push(`<tr>${cells.join('')}</tr>`);
  }
  return `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><meta charset="utf-8"><table><colgroup>${columns.join('')}</colgroup>${rows.join('')}</table></html>`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function getBorderCss(side: string, border: Border | undefined): string {
  return border
    ? `border-${side}: ${border.width}px ${border.kind} ${border.color}`
    : '';
}

function getCss(style: CellStyle): string {
  const decorations = [
    style.isUnderlined && 'underline',
    style.isStruck && 'line-through',
  ].filter(Boolean);

  return [
    // The name comes from the file, and could add other declarations
    `font: ${style.fontSize}pt '${style.fontFamily.replaceAll(/["'();\\]/g, '')}'`,
    style.isBold && 'font-weight: bold',
    style.isItalic && 'font-style: italic',
    decorations.length > 0 && `text-decoration: ${decorations.join(' ')}`,
    style.color && `color: ${style.color}`,
    style.fill && `background: ${style.fill}`,
    style.horizontal && `text-align: ${style.horizontal}`,
    `vertical-align: ${style.vertical}`,
    style.isWrapped && 'white-space: normal',
    getBorderCss('bottom', style.borderBottom),
    getBorderCss('left', style.borderLeft),
    getBorderCss('right', style.borderRight),
    getBorderCss('top', style.borderTop),
    style.format !== 'General' &&
      `mso-number-format: "${style.format.replaceAll(/[^\w ]/g, String.raw`\$&`)}"`,
  ]
    .filter(Boolean)
    .join('; ');
}
