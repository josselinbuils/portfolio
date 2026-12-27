import { applyStroke, type Look } from './looks';

const LINE_MARKERS = ['plus', 'star', 'x'];

export function drawMarker(
  context: CanvasRenderingContext2D,
  marker: Look['marker'],
  { x, y }: { x: number; y: number },
): void {
  if (!marker || marker.symbol === 'none') {
    return;
  }
  const { fill, size, stroke, symbol = '' } = marker;
  const half = size / 2;

  context.beginPath();

  switch (symbol) {
    case 'dash':
      context.rect(x - half, y - half / 4, size, half / 2);
      break;
    case 'diamond':
      context.moveTo(x, y - half);
      context.lineTo(x + half, y);
      context.lineTo(x, y + half);
      context.lineTo(x - half, y);
      context.closePath();
      break;
    case 'dot':
      context.rect(x, y - half / 4, half, half / 2);
      break;
    case 'plus':
    case 'star':
    case 'x':
      if (symbol !== 'x') {
        context.moveTo(x, y - half);
        context.lineTo(x, y + half);
      }
      if (symbol !== 'plus') {
        context.moveTo(x - half, y - half);
        context.lineTo(x + half, y + half);
        context.moveTo(x + half, y - half);
        context.lineTo(x - half, y + half);
      } else {
        context.moveTo(x - half, y);
        context.lineTo(x + half, y);
      }
      break;
    case 'square':
      context.rect(x - half, y - half, size, size);
      break;
    case 'triangle':
      context.moveTo(x, y - half);
      context.lineTo(x + half, y + half);
      context.lineTo(x - half, y + half);
      context.closePath();
      break;
    default:
      context.arc(x, y, half, 0, 2 * Math.PI);
  }
  if (fill && !LINE_MARKERS.includes(symbol)) {
    context.fillStyle = fill;
    context.fill();
  }
  if (applyStroke(context, stroke)) {
    context.stroke();
  }
}
