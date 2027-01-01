export const SPEED_SCREEN = { height: 240, width: 560 };

const FONT = "'Archivo Narrow', 'Arial Narrow', sans-serif";

/** What an electric car shows behind its steering wheel, in km/h. */
export function drawSpeed(
  canvas: HTMLCanvasElement,
  speed: number,
  topSpeed: number,
): void {
  const { height, width } = SPEED_SCREEN;
  const context = canvas.getContext('2d')!;
  const write = (text: string, x: number, y: number, size: number) => {
    context.font = `600 ${size}px ${FONT}`;
    context.fillText(text, x, y);
  };
  const drawBar = (ratio: number, color: string) => {
    context.fillStyle = color;
    context.fillRect(width / 2 - 150, height - 42, 300 * ratio, 8);
  };

  context.fillStyle = '#0c0f16';
  context.fillRect(0, 0, width, height);
  context.textAlign = 'center';
  context.fillStyle = '#f4f6fa';
  write(speed.toFixed(), width / 2, 138, 132);
  context.fillStyle = '#9aa6b8';
  write('km/h', width / 2, 176, 28);
  write('79 %', 82, 60, 30);
  write('D', width - 72, 60, 34);
  drawBar(1, '#2a3344');
  drawBar(Math.min(speed / topSpeed, 1), '#5fb7e8');
}
