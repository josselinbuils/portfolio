import { moveSpan } from '../../../file/helpers/changes';
import { type Axis } from '../../../store/utils/axis';
import { wrapText } from '../../../store/utils/text';
import {
  type ObjectEdge,
  type Sheet,
  type SheetObject,
  type StructureChange,
} from '../../../types/Workbook';
import { COLORS } from './colors';
import { type GridView, type Pane } from './view';

const FONT = '12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const LINE_HEIGHT = 16;
const PADDING = 4;
const LABELS: Record<SheetObject['kind'], string> = {
  chart: 'Chart, kept in the file',
  other: 'Object, kept in the file',
  picture: 'Picture, kept in the file',
};

const images = new WeakMap<Blob, HTMLImageElement>();

/** Pictures, and frames in place of what the app cannot show. */
export function drawObjects(
  context: CanvasRenderingContext2D,
  { columns, rows, sheet }: GridView,
  { rect: paneRect, shift }: Pane,
  onImageLoad: () => void,
): void {
  for (const object of sheet.objects) {
    const { image, kind, text = LABELS[kind] } = object;
    const { end: right, start: left } = getEdges(
      sheet,
      object,
      'column',
      columns,
    );
    const { end: bottom, start: top } = getEdges(sheet, object, 'row', rows);
    const height = bottom - top;
    const width = right - left;
    const x = Math.round(left + shift.x);
    const y = Math.round(top + shift.y);

    if (
      height <= 0 ||
      width <= 0 ||
      x > paneRect.x + paneRect.width ||
      y > paneRect.y + paneRect.height ||
      x + width < paneRect.x ||
      y + height < paneRect.y
    ) {
      continue;
    }
    if (image) {
      const element = getImage(image, onImageLoad);

      if (element.complete && element.naturalWidth > 0) {
        context.drawImage(element, x, y, width, height);
        continue;
      }
      if (!element.complete) {
        continue;
      }
    }
    context.fillStyle = COLORS.objectFill;
    context.fillRect(x, y, width, height);
    context.strokeStyle = COLORS.frozenLine;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.font = FONT;
    context.textAlign = 'center';
    context.fillStyle = COLORS.objectText;

    const lines = wrapText(
      text,
      width - 2 * PADDING,
      (part) => context.measureText(part).width,
    );
    lines.forEach((line, index) => {
      const middle =
        y + height / 2 + (index - (lines.length - 1) / 2) * LINE_HEIGHT;
      context.fillText(line, x + width / 2, middle + 4);
    });
    context.restore();
  }
}

/** In pixels from the start of the sheet. */
export function getEdges(
  { changes = [] }: Sheet,
  object: SheetObject,
  axis: StructureChange['axis'],
  lines: Axis,
): { end: number; start: number } {
  const { end, start } = moveSpan(
    object[`${axis}s`],
    axis,
    object.behavior,
    changes,
  );
  const getOffset = ({ index, offset }: ObjectEdge) =>
    lines.getOffset(index) + offset;

  return { end: getOffset(end), start: getOffset(start) };
}

/** Makes the pictures of a sheet ready to be drawn. */
export async function loadImages({ objects }: Sheet): Promise<void> {
  await Promise.allSettled(
    objects.flatMap(({ image }) =>
      image ? [getImage(image, () => {}).decode()] : [],
    ),
  );
}

function getImage(blob: Blob, onLoad: () => void): HTMLImageElement {
  let image = images.get(blob);

  if (!image) {
    const url = URL.createObjectURL(blob);

    const handleEnd = () => {
      URL.revokeObjectURL(url);
      onLoad();
    };

    image = new Image();
    image.onerror = handleEnd;
    image.onload = handleEnd;
    image.src = url;
    images.set(blob, image);
  }
  return image;
}
