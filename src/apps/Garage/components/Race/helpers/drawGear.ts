export const GEAR_SCREEN = { height: 88, width: 104 };

/** The gear of a car, in its dashboard. */
export function drawGear(canvas: HTMLCanvasElement, gear: string): void {
  const { height, width } = canvas;
  const context = canvas.getContext('2d')!;

  context.fillStyle = '#050505';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#f0efec';
  context.font = "500 84px 'Archivo Narrow', 'Arial Narrow', sans-serif";
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(gear, width / 2, height / 2 + 5);
}
